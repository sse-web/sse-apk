import { defineEventHandler, getQuery, setHeader, setResponseStatus } from "h3";
import { getSession } from "../../utils/auth";
import {
  fetchRawGitHubReleases,
  normalizeGitHubRepoSlug,
  syncAppReleasesFromGitHub,
} from "../../utils/github-sync";
import {
  DEFAULT_SYNC_FORMATS,
  inferPlatformAndFormatFromFilename,
  isInstallableReleaseAsset,
} from "../../../shared/utils/platforms";
import type { FileFormat } from "../../../shared/types/apk";

function parseCsvList(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  if (!sess || !sess.user.isAdmin) {
    setResponseStatus(event, 403);
    return { error: "Admin access required." };
  }

  const query = getQuery(event);
  const repoSlug = normalizeGitHubRepoSlug(String(query.repo || ""));
  if (!repoSlug) {
    setResponseStatus(event, 400);
    return {
      error: "Enter a GitHub repository as owner/repo or full GitHub URL.",
    };
  }

  const includeKeywords = parseCsvList(String(query.include || ""));
  const excludeKeywords = parseCsvList(String(query.exclude || ""));
  const rawFormats = parseCsvList(String(query.formats || "")) as FileFormat[];
  const includeFormats =
    rawFormats.length > 0 ? rawFormats : DEFAULT_SYNC_FORMATS;
  const includePrereleases = String(query.prereleases || "") === "1";
  const rawMaxParam =
    query.maxReleases !== undefined ? String(query.maxReleases) : "";
  const maxReleases =
    rawMaxParam === "" || Number(rawMaxParam) <= 0
      ? 0
      : Math.max(1, Math.min(Number(rawMaxParam) || 0, 500));
  const forceRefresh = String(query.refresh || "") === "1";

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
    setResponseStatus(event, 502);
    return { error: synced.error };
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

  return {
    ok: true,
    repo: repoSlug,
    syncedAt: synced.syncedAt,
    builds: synced.releases,
    releaseNotes: synced.releaseNotes,
    skippedAssets: synced.skippedAssets,
    detectedEditions,
    latestAllAssets,
    totalReleasesFound: rawList.releases.length,
  };
});
