import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  inferPlatformAndFormatFromFilename,
  isInstallableReleaseAsset,
} from "@/lib/platforms";
import type { PlatformId } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface GitHubReleaseApiItem {
  id?: number;
  tag_name?: string;
  name?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  created_at?: string;
  assets?: Array<{
    id?: number;
    name?: string;
    size?: number;
    digest?: string | null;
    browser_download_url?: string;
  }>;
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
  const requestedTag = (searchParams.get("tag") || "").trim();
  const platformsParam = (searchParams.get("platforms") || "").trim();
  const allowedPlatforms = new Set<PlatformId>(
    platformsParam
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean) as PlatformId[]
  );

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
    "User-Agent": "SSE-APK/1.1",
  };
  const ghToken = (process.env.GITHUB_API_TOKEN || "").trim();
  if (ghToken) headers.Authorization = `Bearer ${ghToken}`;

  try {
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        repo
      )}/releases?per_page=10`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(12_000) }
    );
    if (!res.ok) {
      return NextResponse.json(
        { error: `GitHub returned HTTP ${res.status} for ${owner}/${repo}.` },
        { status: res.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rawReleases = (await res.json()) as GitHubReleaseApiItem[];
    const list = (Array.isArray(rawReleases) ? rawReleases : []).filter(
      (r) => !r.draft && Boolean(r.tag_name)
    );

    if (list.length === 0) {
      return NextResponse.json(
        { error: `No published GitHub Releases found for ${owner}/${repo}.` },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    const selected = requestedTag
      ? list.find(
          (r) =>
            String(r.tag_name || "").toLowerCase() === requestedTag.toLowerCase()
        ) || list[0]
      : list[0];

    const version = String(selected.tag_name || "1.0.0").replace(/^v/i, "");
    const changelog = String(selected.body || "").slice(0, 6000);
    const createdAt =
      selected.published_at || selected.created_at || new Date().toISOString();

    const skippedAssets: string[] = [];
    const importedBuilds = [];

    for (const asset of selected.assets || []) {
      const name = String(asset.name || "").trim();
      const url = String(asset.browser_download_url || "").trim();
      if (!name || !url) continue;

      if (!isInstallableReleaseAsset(name)) {
        skippedAssets.push(name);
        continue;
      }

      const inferred = inferPlatformAndFormatFromFilename(name);
      if (
        allowedPlatforms.size > 0 &&
        !allowedPlatforms.has(inferred.platform)
      ) {
        skippedAssets.push(name);
        continue;
      }

      let sha256: string | null = null;
      if (
        typeof asset.digest === "string" &&
        asset.digest.toLowerCase().startsWith("sha256:")
      ) {
        sha256 = asset.digest.slice(7).trim();
      }

      importedBuilds.push({
        id: `gh-${asset.id || Date.now().toString(36)}`,
        version,
        platform: inferred.platform,
        fileFormat: inferred.fileFormat,
        arch: inferred.arch,
        fileName: name,
        fileSize: formatBytes(Number(asset.size || 0)),
        sha256,
        minOsVersion: null,
        changelog,
        isLatest: true,
        isPrerelease: Boolean(selected.prerelease),
        downloadCount: 0,
        downloadUrl: url,
        createdAt,
      });
    }

    const availableReleases = list.map((r) => ({
      tagName: String(r.tag_name || ""),
      name: String(r.name || r.tag_name || ""),
      prerelease: Boolean(r.prerelease),
      publishedAt: r.published_at || r.created_at || "",
      installableCount: (r.assets || []).filter((a) =>
        isInstallableReleaseAsset(String(a.name || ""))
      ).length,
    }));

    return NextResponse.json(
      {
        ok: true,
        owner,
        repo,
        tagName: String(selected.tag_name || ""),
        version,
        changelog,
        builds: importedBuilds,
        skippedAssets,
        availableReleases,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not reach GitHub API." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
