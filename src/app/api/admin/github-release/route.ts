import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  fetchRawGitHubReleases,
  normalizeGitHubRepoSlug,
  syncAppReleasesFromGitHub,
} from "@/lib/github-sync";
import {
  DEFAULT_SYNC_FORMATS,
  inferPlatformAndFormatFromFilename,
  isInstallableReleaseAsset,
} from "@/lib/platforms";
import type { FileFormat } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

function parseCsvList(raw: string | null): string[] {
  return (raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function GET(req: Request) {
  const sess = await getSession();
  if (!sess || !sess.user.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403, headers: NO_CACHE }
    );
  }

  const { searchParams } = new URL(req.url);
  const repoSlug = normalizeGitHubRepoSlug(searchParams.get("repo") || "");
  if (!repoSlug) {
    return NextResponse.json(
      { error: "Enter a GitHub repository as owner/repo or full GitHub URL." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const includeKeywords = parseCsvList(searchParams.get("include"));
  const excludeKeywords = parseCsvList(searchParams.get("exclude"));
  const rawFormats = parseCsvList(searchParams.get("formats")) as FileFormat[];
  const includeFormats =
    rawFormats.length > 0 ? rawFormats : DEFAULT_SYNC_FORMATS;
  const includePrereleases = searchParams.get("prereleases") === "1";
  const rawMaxParam = searchParams.get("maxReleases");
  const maxReleases =
    rawMaxParam === null || rawMaxParam === "" || Number(rawMaxParam) <= 0
      ? 0
      : Math.max(1, Math.min(Number(rawMaxParam) || 0, 500));
  const forceRefresh = searchParams.get("refresh") === "1";

  const [synced, rawList] = await Promise.all([
    syncAppReleasesFromGitHub({
      config: {
        enabled: true,
        repo: repoSlug,
        includeKeywords,
        excludeKeywords,
        includeFormats,
        includePrereleases,
        maxReleases,
      },
      includeRawUrls: true,
      forceRefresh,
      fetchAllReleases: maxReleases === 0,
    }),
    fetchRawGitHubReleases(repoSlug, { forceRefresh, perPage: 100 }),
  ]);

  if (synced.error && synced.releases.length === 0) {
    return NextResponse.json(
      { error: synced.error },
      { status: 502, headers: NO_CACHE }
    );
  }

  const detectedEditions = Array.from(
    new Set(synced.releases.map((b) => b.edition).filter(Boolean))
  );

  const latestRaw = rawList.releases[0];
  const latestAllAssets = (latestRaw?.assets || [])
    .map((a) => String(a.name || "").trim())
    .filter((n) => n && isInstallableReleaseAsset(n))
    .map((n) => {
      const inf = inferPlatformAndFormatFromFilename(n);
      return {
        name: n,
        platform: inf.platform,
        fileFormat: inf.fileFormat,
        edition: inf.edition,
      };
    });

  return NextResponse.json(
    {
      ok: true,
      repo: repoSlug,
      syncedAt: synced.syncedAt,
      builds: synced.releases,
      releaseNotes: synced.releaseNotes,
      skippedAssets: synced.skippedAssets,
      detectedEditions,
      latestAllAssets,
      totalReleasesFound: rawList.releases.length,
    },
    { status: 200, headers: NO_CACHE }
  );
}
