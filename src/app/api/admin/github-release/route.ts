import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { inferPlatformAndFormatFromFilename } from "@/lib/platforms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function GET(req: Request) {
  const sess = await getSession();
  if (!sess || !sess.user.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { searchParams } = new URL(req.url);
  const rawRepo = (searchParams.get("repo") || "")
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");

  const parts = rawRepo.split("/").filter(Boolean);
  if (parts.length < 2) {
    return NextResponse.json(
      { error: "Enter a GitHub repository as owner/repo or full GitHub URL." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const owner = parts[0];
  const repo = parts[1];
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "SSE-APK/1.0",
  };
  const ghToken = (process.env.GITHUB_API_TOKEN || "").trim();
  if (ghToken) headers.Authorization = `Bearer ${ghToken}`;

  try {
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        repo
      )}/releases/latest`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(10_000) }
    );
    if (!res.ok) {
      return NextResponse.json(
        { error: `GitHub returned HTTP ${res.status} for ${owner}/${repo}.` },
        { status: res.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rel = (await res.json()) as {
      tag_name?: string;
      body?: string;
      prerelease?: boolean;
      published_at?: string;
      assets?: Array<{
        id?: number;
        name?: string;
        size?: number;
        browser_download_url?: string;
      }>;
    };

    const version = String(rel.tag_name || "1.0.0").replace(/^v/i, "");
    const changelog = String(rel.body || "").slice(0, 1800);
    const createdAt = rel.published_at || new Date().toISOString();

    const importedBuilds = (rel.assets || [])
      .filter((a) => a.name && a.browser_download_url)
      .map((a) => {
        const name = String(a.name);
        const inferred = inferPlatformAndFormatFromFilename(name);
        return {
          id: `gh-${a.id || Date.now().toString(36)}`,
          version,
          platform: inferred.platform,
          fileFormat: inferred.fileFormat,
          arch: inferred.arch,
          fileName: name,
          fileSize: formatBytes(Number(a.size || 0)),
          sha256: null,
          minOsVersion: null,
          changelog,
          isLatest: true,
          isPrerelease: Boolean(rel.prerelease),
          downloadCount: 0,
          downloadUrl: String(a.browser_download_url),
          createdAt,
        };
      });

    return NextResponse.json(
      { ok: true, version, builds: importedBuilds },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not reach GitHub API." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
