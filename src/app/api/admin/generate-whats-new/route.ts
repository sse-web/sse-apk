import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  fetchRawGitHubReleases,
  normalizeGitHubRepoSlug,
} from "@/lib/github-sync";
import { compareVersionsDesc } from "@/lib/platforms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

function pickMostRecentReleaseNote(
  releases: Array<{ version?: string; createdAt?: string; isLatest?: boolean; isDeprecated?: boolean; changelog?: string }>,
  releaseNotes: Record<string, string>
): { version: string; note: string } | null {
  const map = new Map<string, { time: number; isLatest: boolean; isDeprecated: boolean; fallbackNote: string }>();
  for (const r of releases) {
    const ver = String(r.version || "").trim().replace(/^v/i, "");
    if (!ver) continue;
    const t = Date.parse(String(r.createdAt || "")) || 0;
    const prev = map.get(ver);
    if (!prev) {
      map.set(ver, {
        time: t,
        isLatest: Boolean(r.isLatest),
        isDeprecated: Boolean(r.isDeprecated),
        fallbackNote: String(r.changelog || "").trim(),
      });
    } else {
      prev.time = Math.max(prev.time, t);
      prev.isLatest = prev.isLatest || Boolean(r.isLatest);
      prev.isDeprecated = prev.isDeprecated && Boolean(r.isDeprecated);
      if (!prev.fallbackNote && r.changelog) {
        prev.fallbackNote = String(r.changelog).trim();
      }
    }
  }

  const ordered = Array.from(map.entries()).sort((a, b) => {
    if (a[1].isLatest !== b[1].isLatest) return a[1].isLatest ? -1 : 1;
    if (a[1].isDeprecated !== b[1].isDeprecated) return a[1].isDeprecated ? 1 : -1;
    if (b[1].time !== a[1].time) return b[1].time - a[1].time;
    return compareVersionsDesc(a[0], b[0]);
  });

  for (const [ver, meta] of ordered) {
    const note = (releaseNotes[ver] || meta.fallbackNote || "").trim();
    if (note) return { version: ver, note };
  }

  const sortedKeys = Object.keys(releaseNotes).sort(compareVersionsDesc);
  for (const ver of sortedKeys) {
    const note = (releaseNotes[ver] || "").trim();
    if (note) return { version: ver, note };
  }

  return null;
}

function summarizeLocally(appName: string, version: string, rawNotes: string): string {
  const lines = rawNotes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("---"));
  const bullets = lines
    .map((l) => l.replace(/^[-*•]\s*/, "").trim())
    .filter((l) => l.length > 4)
    .slice(0, 6);
  if (bullets.length === 0) {
    return `${appName} v${version} brings performance improvements, stability updates, and bug fixes.`;
  }
  return `### Highlights in v${version}\n` + bullets.map((b) => `- ${b}`).join("\n");
}

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: NO_CACHE }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    mode?: "release" | "ai";
    appName?: string;
    repo?: string;
    releaseNotes?: Record<string, string>;
    releases?: Array<{
      version?: string;
      createdAt?: string;
      isLatest?: boolean;
      isDeprecated?: boolean;
      changelog?: string;
    }>;
  } | null;

  const mode = body?.mode === "ai" ? "ai" : "release";
  const appName = String(body?.appName || "App").trim();
  const repo = normalizeGitHubRepoSlug(body?.repo || "");

  let latestVersion = "";
  let rawNote = "";
  let publishedAt = "";

  // 1) If a GitHub repo is configured, always check live releases sorted by published_at/created_at DESC
  if (repo) {
    const gh = await fetchRawGitHubReleases(repo, {
      forceRefresh: true,
      perPage: 40,
    });
    const sorted = [...gh.releases]
      .filter((r) => !r.draft)
      .sort((a, b) => {
        const ta = Date.parse(String(a.published_at || a.created_at || "")) || 0;
        const tb = Date.parse(String(b.published_at || b.created_at || "")) || 0;
        if (tb !== ta) return tb - ta;
        const va = String(a.tag_name || "").replace(/^v/i, "");
        const vb = String(b.tag_name || "").replace(/^v/i, "");
        return compareVersionsDesc(va, vb);
      });

    const chosen =
      sorted.find((r) => !r.prerelease && String(r.body || "").trim()) ||
      sorted.find((r) => String(r.body || "").trim()) ||
      sorted[0];

    if (chosen) {
      latestVersion = String(chosen.tag_name || "").trim().replace(/^v/i, "");
      rawNote = String(chosen.body || "").trim();
      publishedAt = String(chosen.published_at || chosen.created_at || "");
    }
  }

  // 2) Fallback to passed releases + releaseNotes sorted by timestamp DESC -> semver DESC
  if (!rawNote) {
    const picked = pickMostRecentReleaseNote(
      body?.releases || [],
      body?.releaseNotes || {}
    );
    if (picked) {
      latestVersion = picked.version;
      rawNote = picked.note;
    }
  }

  if (!rawNote) {
    return NextResponse.json(
      {
        error:
          "No release notes found yet. Connect a GitHub repo or add a release first.",
      },
      { status: 404, headers: NO_CACHE }
    );
  }

  if (mode === "release") {
    return NextResponse.json(
      {
        ok: true,
        source: "release",
        version: latestVersion,
        publishedAt,
        whatsNew: rawNote.slice(0, 4000),
      },
      { headers: NO_CACHE }
    );
  }

  // AI mode: try Gemini API if GEMINI_API_KEY is configured, otherwise clean local summary
  const geminiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();

  if (geminiKey) {
    try {
      const prompt = `Summarize the following release notes for the app "${appName}" (version ${latestVersion || "latest"}) into a crisp, user-friendly "What's New" changelog in Markdown (max 6 short bullet points, highlighting key features and fixes without raw file paths or commit hashes):\n\n${rawNote.slice(0, 6000)}`;
      const aiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
          signal: AbortSignal.timeout(12_000),
        }
      );
      if (aiRes.ok) {
        const aiJson = (await aiRes.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const text = aiJson.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("")
          .trim();
        if (text) {
          return NextResponse.json(
            {
              ok: true,
              source: "ai",
              version: latestVersion,
              publishedAt,
              whatsNew: text.slice(0, 4000),
            },
            { headers: NO_CACHE }
          );
        }
      }
    } catch {
      /* fallback to local summary */
    }
  }

  return NextResponse.json(
    {
      ok: true,
      source: "ai-fallback",
      version: latestVersion,
      publishedAt,
      whatsNew: summarizeLocally(appName, latestVersion || "latest", rawNote),
    },
    { headers: NO_CACHE }
  );
}
