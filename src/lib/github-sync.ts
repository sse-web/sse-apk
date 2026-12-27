import {
  DEFAULT_SYNC_FORMATS,
  inferPlatformAndFormatFromFilename,
  isFilenameDeprecated,
  isInstallableReleaseAsset,
  versionMatchesDeprecationRule,
} from "./platforms";
import { isPluginAsset } from "./plugins-core";
import type { FileFormat, GitHubSyncConfig, ReleaseBuildDTO } from "./types";

interface RawGitHubRelease {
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

interface RepoReleasesCacheEntry {
  repoKey: string;
  etag: string | null;
  rawReleases: RawGitHubRelease[];
  fetchedAt: number;
  expiresAt: number;
}

const SOFT_TTL_MS = 5 * 60_000; // 5 minutes before conditional ETag re-check

declare global {
  // eslint-disable-next-line no-var
  var _sseApkGithubReleaseCache: Map<string, RepoReleasesCacheEntry> | undefined;
}

function getCache(): Map<string, RepoReleasesCacheEntry> {
  if (!globalThis._sseApkGithubReleaseCache) {
    globalThis._sseApkGithubReleaseCache = new Map();
  }
  return globalThis._sseApkGithubReleaseCache;
}

export function normalizeGitHubRepoSlug(raw: string): string {
  const cleaned = (raw || "")
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const parts = cleaned.split("/").filter(Boolean);
  if (parts.length < 2) return "";
  return `${parts[0]}/${parts[1]}`;
}

export function invalidateGitHubRepoCache(repo?: string | null): void {
  const cache = getCache();
  if (!repo) {
    cache.clear();
    return;
  }
  const norm = normalizeGitHubRepoSlug(repo).toLowerCase();
  if (!norm) return;
  for (const key of Array.from(cache.keys())) {
    if (key.toLowerCase() === norm) cache.delete(key);
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isGitHubReleaseMarkedDeprecated(rel: RawGitHubRelease): boolean {
  const title = String(rel.name || "").trim();
  const body = String(rel.body || "").trim();
  if (/^\[?deprecated\]?\b/i.test(title)) return true;
  if (/^\[?deprecated\]?\s*[:\-]/i.test(body)) return true;
  return false;
}

export async function fetchRawGitHubReleases(
  repoInput: string,
  opts?: { forceRefresh?: boolean; perPage?: number }
): Promise<{
  ok: boolean;
  repoSlug: string;
  releases: RawGitHubRelease[];
  syncedAt: string;
  error?: string;
}> {
  const repoSlug = normalizeGitHubRepoSlug(repoInput);
  if (!repoSlug) {
    return {
      ok: false,
      repoSlug: "",
      releases: [],
      syncedAt: new Date().toISOString(),
      error: "Invalid GitHub repository format (use owner/repo).",
    };
  }

  const cache = getCache();
  const key = repoSlug.toLowerCase();
  const cached = cache.get(key);
  const now = Date.now();

  if (!opts?.forceRefresh && cached && now < cached.expiresAt) {
    return {
      ok: true,
      repoSlug,
      releases: cached.rawReleases,
      syncedAt: new Date(cached.fetchedAt).toISOString(),
    };
  }

  const [owner, repo] = repoSlug.split("/");
  const perPage = Math.max(1, Math.min(opts?.perPage ?? 100, 100));
  const maxPages = perPage >= 100 ? 5 : 1;
  const baseHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "SSE-APK/2.0",
  };
  const ghToken = (process.env.GITHUB_API_TOKEN || "").trim();
  if (ghToken) baseHeaders.Authorization = `Bearer ${ghToken}`;

  const page1Headers: Record<string, string> = { ...baseHeaders };
  if (!opts?.forceRefresh && cached?.etag) {
    page1Headers["If-None-Match"] = cached.etag;
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        repo
      )}/releases?per_page=${perPage}&page=1`,
      {
        headers: page1Headers,
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }
    );

    if (res.status === 304 && cached) {
      cached.fetchedAt = now;
      cached.expiresAt = now + SOFT_TTL_MS;
      return {
        ok: true,
        repoSlug,
        releases: cached.rawReleases,
        syncedAt: new Date(now).toISOString(),
      };
    }

    if (!res.ok) {
      if (cached) {
        return {
          ok: true,
          repoSlug,
          releases: cached.rawReleases,
          syncedAt: new Date(cached.fetchedAt).toISOString(),
          error: `GitHub returned HTTP ${res.status}; serving cached releases.`,
        };
      }
      return {
        ok: false,
        repoSlug,
        releases: [],
        syncedAt: new Date(now).toISOString(),
        error: `GitHub API returned HTTP ${res.status} for ${repoSlug}.`,
      };
    }

    const firstPage = (await res.json()) as RawGitHubRelease[];
    const allRaw: RawGitHubRelease[] = Array.isArray(firstPage) ? [...firstPage] : [];

    // Paginate remaining pages if page 1 was full (so ALL releases are fetched)
    if (allRaw.length >= perPage && maxPages > 1) {
      for (let page = 2; page <= maxPages; page++) {
        try {
          const nextRes = await fetch(
            `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
              repo
            )}/releases?per_page=${perPage}&page=${page}`,
            {
              headers: baseHeaders,
              cache: "no-store",
              signal: AbortSignal.timeout(10_000),
            }
          );
          if (!nextRes.ok) break;
          const nextJson = (await nextRes.json()) as RawGitHubRelease[];
          if (!Array.isArray(nextJson) || nextJson.length === 0) break;
          allRaw.push(...nextJson);
          if (nextJson.length < perPage) break;
        } catch {
          break;
        }
      }
    }

    const published = allRaw.filter((r) => !r.draft && Boolean(r.tag_name));

    const entry: RepoReleasesCacheEntry = {
      repoKey: key,
      etag: res.headers.get("etag"),
      rawReleases: published,
      fetchedAt: now,
      expiresAt: now + SOFT_TTL_MS,
    };
    if (cache.size > 60) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(key, entry);

    return {
      ok: true,
      repoSlug,
      releases: published,
      syncedAt: new Date(now).toISOString(),
    };
  } catch {
    if (cached) {
      return {
        ok: true,
        repoSlug,
        releases: cached.rawReleases,
        syncedAt: new Date(cached.fetchedAt).toISOString(),
        error: "Could not reach GitHub; serving cached releases.",
      };
    }
    return {
      ok: false,
      repoSlug,
      releases: [],
      syncedAt: new Date(now).toISOString(),
      error: "Network error contacting GitHub API.",
    };
  }
}

function matchesKeywordFilters(
  fileName: string,
  includeKeywords: string[],
  excludeKeywords: string[]
): boolean {
  const low = fileName.toLowerCase();
  const inc = includeKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
  const exc = excludeKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean);

  if (inc.length > 0 && !inc.some((k) => low.includes(k))) {
    return false;
  }
  if (exc.length > 0 && exc.some((k) => low.includes(k))) {
    return false;
  }
  return true;
}

export async function syncAppReleasesFromGitHub(params: {
  config: GitHubSyncConfig;
  includeRawUrls: boolean;
  releaseDownloadCounts?: Record<string, number>;
  forceRefresh?: boolean;
  includePrereleasesOverride?: boolean;
  fetchAllReleases?: boolean;
  deprecatedVersions?: string[];
  deprecatedReleaseIds?: string[];
  deprecationReasons?: Record<string, string>;
}): Promise<{
  releases: ReleaseBuildDTO[];
  releaseNotes: Record<string, string>;
  skippedAssets: string[];
  syncedAt: string;
  error: string | null;
}> {
  const {
    config,
    includeRawUrls,
    releaseDownloadCounts = {},
    forceRefresh,
    includePrereleasesOverride,
    fetchAllReleases,
    deprecatedVersions = [],
    deprecatedReleaseIds = [],
    deprecationReasons = {},
  } = params;

  const rawMax =
    typeof config.maxReleases === "number" ? config.maxReleases : 0;
  const fetchAll = Boolean(fetchAllReleases) || rawMax <= 0;
  const maxReleases = fetchAll ? 500 : Math.max(1, Math.min(rawMax, 500));
  const includePrereleases =
    includePrereleasesOverride !== undefined
      ? includePrereleasesOverride
      : Boolean(config.includePrereleases);

  const allowedFormats = new Set<FileFormat>(
    config.includeFormats && config.includeFormats.length > 0
      ? config.includeFormats
      : DEFAULT_SYNC_FORMATS
  );

  const normalizedDepRules = deprecatedVersions
    .map((v) => v.trim().replace(/^v/i, ""))
    .filter(Boolean);
  const deprecatedIdSet = new Set(
    deprecatedReleaseIds.map((id) => id.trim())
  );

  const fetched = await fetchRawGitHubReleases(config.repo, {
    forceRefresh,
    perPage: 100,
  });

  if (!fetched.ok) {
    return {
      releases: [],
      releaseNotes: {},
      skippedAssets: [],
      syncedAt: fetched.syncedAt,
      error: fetched.error || "GitHub sync failed.",
    };
  }

  const filtered = fetched.releases.filter(
    (r) => includePrereleases || !r.prerelease
  );
  const eligibleReleases = fetchAll ? filtered : filtered.slice(0, maxReleases);

  const builds: ReleaseBuildDTO[] = [];
  const releaseNotes: Record<string, string> = {};
  const skippedAssets: string[] = [];

  // Strictly ONE latest release version: the newest non-prerelease, non-deprecated release that has at least 1 matching asset.
  let latestStableVersion: string | null = null;

  for (const rel of eligibleReleases) {
    const version = String(rel.tag_name || "1.0.0").replace(/^v/i, "").trim();
    const versionLow = version.toLowerCase();
    const notes = String(rel.body || "").trim().slice(0, 12_000);
    const createdAt =
      rel.published_at || rel.created_at || new Date().toISOString();
    const matchedRule = normalizedDepRules.find((rule) =>
      versionMatchesDeprecationRule(version, rule)
    );
    const releaseDeprecated =
      Boolean(matchedRule) || isGitHubReleaseMarkedDeprecated(rel);

    const matchedForThisRelease: ReleaseBuildDTO[] = [];

    const assetNames = (rel.assets || []).map((a) => String(a.name || "").trim());
    for (const asset of rel.assets || []) {
      const name = String(asset.name || "").trim();
      const url = String(asset.browser_download_url || "").trim();
      if (!name || !url) continue;

      // Plugins have their own list; they are not builds of the app.
      if (isPluginAsset(name, assetNames) || !isInstallableReleaseAsset(name)) {
        skippedAssets.push(name);
        continue;
      }

      const inferred = inferPlatformAndFormatFromFilename(name);
      if (!allowedFormats.has(inferred.fileFormat)) {
        skippedAssets.push(name);
        continue;
      }

      if (
        !matchesKeywordFilters(
          name,
          config.includeKeywords || [],
          config.excludeKeywords || []
        )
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

      const id = `gh-${asset.id || `${version}-${name.replace(/[^a-z0-9]/gi, "").slice(0, 12)}`}`;
      const isDeprecated =
        releaseDeprecated ||
        deprecatedIdSet.has(id) ||
        isFilenameDeprecated(name);

      const deprecationReason = isDeprecated
        ? deprecationReasons[id] ||
          deprecationReasons[version] ||
          deprecationReasons[versionLow] ||
          (matchedRule
            ? deprecationReasons[matchedRule] ||
              deprecationReasons[matchedRule.toLowerCase()]
            : null) ||
          (matchedRule && /[x*]/i.test(matchedRule)
            ? `Blocked by deprecation rule v${matchedRule}`
            : null)
        : null;

      matchedForThisRelease.push({
        id,
        version,
        platform: inferred.platform,
        fileFormat: inferred.fileFormat,
        arch: inferred.arch,
        edition: inferred.edition,
        fileName: name,
        fileSize: formatBytes(Number(asset.size || 0)),
        sha256,
        minOsVersion: null,
        changelog: "",
        isLatest: false, // assigned strictly below for the single latest stable release
        isPrerelease: Boolean(rel.prerelease),
        isDeprecated,
        deprecationReason,
        downloadCount: Number(releaseDownloadCounts[id] || 0),
        source: "github",
        hasDownloadUrl: true,
        ...(includeRawUrls ? { downloadUrl: url } : {}),
        createdAt,
      });
    }

    if (matchedForThisRelease.length > 0) {
      const hasDownloadableBuild = matchedForThisRelease.some(
        (b) => !b.isDeprecated
      );
      if (!latestStableVersion && !rel.prerelease && !releaseDeprecated && hasDownloadableBuild) {
        latestStableVersion = version;
      }

      for (const b of matchedForThisRelease) {
        b.isLatest =
          !b.isDeprecated &&
          !b.isPrerelease &&
          latestStableVersion === version;
        builds.push(b);
      }

      if (notes && !releaseNotes[version]) {
        releaseNotes[version] = notes;
      }
    }
  }

  return {
    releases: builds,
    releaseNotes,
    skippedAssets,
    syncedAt: fetched.syncedAt,
    error: fetched.error || null,
  };
}
