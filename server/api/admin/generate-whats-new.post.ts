import { defineEventHandler, readBody, setHeader, setResponseStatus } from "h3";
import { getSession } from "../../utils/auth";
import {
  normalizeGitHubRepoSlug,
  syncAppReleasesFromGitHub,
} from "../../utils/github-sync";
import { DEFAULT_SYNC_FORMATS } from "../../../shared/utils/platforms";

function buildSmartReleaseSummary(rawNotes: string, version?: string): string {
  const cleaned = (rawNotes || "").replace(/\r\n/g, "\n").trim();
  if (!cleaned) {
    return version
      ? `- Updated to v${version} with performance improvements and stability fixes.`
      : "- Performance improvements and bug fixes.";
  }

  const lines = cleaned.split("\n");
  const bullets: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^#{1,4}\s+/.test(line) || /^[-*_]{3,}$/.test(line)) continue;
    if (/^[-*+]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      let text = line.replace(/^([-*+]|\d+\.)\s+/, "").trim();
      // Remove overly verbose full file paths inside backticks to keep Play Store notes readable
      text = text.replace(/`[a-zA-Z0-9_./-]{28,}`/g, (m) => {
        const inner = m.slice(1, -1);
        const base = inner.split("/").pop() || inner;
        return `\`${base}\``;
      });
      if (text.length >= 6) {
        bullets.push(`- ${text}`);
      }
    }
    if (bullets.length >= 6) break;
  }

  if (bullets.length > 0) {
    return bullets.join("\n");
  }

  // Fallback to first 2 non-empty paragraphs
  const paras = cleaned
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, " ").trim())
    .filter(Boolean)
    .slice(0, 2);
  return paras.map((p) => `- ${p}`).join("\n");
}

async function generateWithAi(params: {
  appName: string;
  version: string;
  changelog: string;
  description: string;
}): Promise<string | null> {
  const prompt = `You write concise, user-friendly "What's New & Fixes" release notes for an Android App Store (like Google Play Store).
App: ${params.appName}${params.version ? ` (v${params.version})` : ""}
Raw Release Notes / Context:
${params.changelog || params.description || "General release update."}

Write 3 to 5 short, crisp Markdown bullet points summarizing the new features, improvements, and bug fixes for end users.
Rules:
- Avoid raw internal file paths (like src/foo/Bar.kt) or commit hashes.
- Use clear, active language with bold 2-3 word lead-ins.
- Output ONLY the bullet list (no intro or outro).`;

  const geminiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 320 },
          }),
          signal: AbortSignal.timeout(15_000),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as any;
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return text;
      }
    } catch {
      /* fall through to next provider or heuristic */
    }
  }

  const openaiKey = (
    process.env.OPENAI_API_KEY ||
    process.env.GROQ_API_KEY ||
    ""
  ).trim();
  if (openaiKey) {
    const isGroq = !process.env.OPENAI_API_KEY && Boolean(process.env.GROQ_API_KEY);
    const endpoint = isGroq
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://api.openai.com/v1/chat/completions";
    const model = isGroq ? "llama-3.3-70b-versatile" : "gpt-4o-mini";
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.4,
          max_tokens: 320,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) {
        const json = (await res.json()) as any;
        const text = json?.choices?.[0]?.message?.content?.trim();
        if (text) return text;
      }
    } catch {
      /* fall through */
    }
  }

  return null;
}

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  if (!sess || !sess.user.isAdmin) {
    setResponseStatus(event, 403);
    return { error: "Admin access required." };
  }

  const body = (await readBody(event).catch(() => ({}))) as Record<string, unknown>;
  const appName = String(body.appName || "SSE App").trim();
  let version = String(body.version || "").trim().replace(/^v/i, "");
  let changelog = String(body.changelog || "").trim();
  const description = String(body.description || "").trim();
  const repo = normalizeGitHubRepoSlug(String(body.repo || ""));
  const mode = String(body.mode || "ai").toLowerCase(); // "release" | "ai"

  // Auto-fetch latest GitHub release notes if changelog wasn't passed
  if (!changelog && repo) {
    const synced = await syncAppReleasesFromGitHub({
      config: {
        enabled: true,
        repo,
        includeKeywords: [],
        excludeKeywords: [],
        includeFormats: [...DEFAULT_SYNC_FORMATS],
        includePrereleases: true,
        maxReleases: 5,
      },
      includeRawUrls: false,
      forceRefresh: false,
    });
    const latest =
      synced.releases.find((r) => r.isLatest && !r.isDeprecated) ||
      synced.releases[0];
    if (latest) {
      version = version || latest.version;
      changelog = synced.releaseNotes[latest.version] || latest.changelog || "";
    }
  }

  if (mode === "release") {
    return {
      ok: true,
      source: "release",
      version: version || null,
      whatsNew: buildSmartReleaseSummary(changelog, version),
    };
  }

  const aiResult = await generateWithAi({
    appName,
    version,
    changelog,
    description,
  });

  if (aiResult) {
    return {
      ok: true,
      source: "ai",
      version: version || null,
      whatsNew: aiResult,
    };
  }

  return {
    ok: true,
    source: "smart-release",
    version: version || null,
    whatsNew: buildSmartReleaseSummary(changelog, version),
  };
});
