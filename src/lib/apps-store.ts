import type { Document } from "mongodb";
import {
  normalizeGitHubRepoSlug,
  syncAppReleasesFromGitHub,
} from "./github-sync";
import { getApkCollections, isMongoConfigured } from "./mongodb";
import {
  DEFAULT_SYNC_FORMATS,
  detectEditionFromFilename,
} from "./platforms";
import { SEED_APK_APPS } from "./seed-apps";
import type {
  ApkAppDTO,
  CpuArch,
  FileFormat,
  GitHubSyncConfig,
  PlatformId,
  ReleaseBuildDTO,
} from "./types";

declare global {
  // eslint-disable-next-line no-var
  var _sseApkSeeded: boolean | undefined;
}

const VALID_PLATFORMS = new Set<PlatformId>([
  "android",
  "windows",
  "macos",
  "linux",
  "ios",
  "other",
]);

const VALID_FORMATS = new Set<FileFormat>([
  "apk",
  "aab",
  "exe",
  "msi",
  "dmg",
  "pkg",
  "appimage",
  "deb",
  "rpm",
  "ipa",
  "zip",
  "tar.gz",
  "other",
]);

const VALID_ARCHS = new Set<CpuArch>([
  "universal",
  "x64",
  "arm64",
  "x86",
  "armeabi-v7a",
]);

export function slugifyApp(raw: string): string {
  return (raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function sanitizeInlineSvg(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("<svg") || !trimmed.endsWith("</svg>")) return null;
  if (/<script|on\w+\s*=|javascript:/i.test(trimmed)) return null;
  return trimmed.slice(0, 12_000);
}

export function normalizeGitHubSyncConfig(
  raw: unknown
): GitHubSyncConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const repo = normalizeGitHubRepoSlug(String(obj.repo || ""));
  const enabled = Boolean(obj.enabled && repo);
  if (!repo && !enabled) return null;

  const includeFormats = Array.isArray(obj.includeFormats)
    ? (obj.includeFormats
        .map((f) => String(f || "").trim().toLowerCase())
        .filter((f) => VALID_FORMATS.has(f as FileFormat)) as FileFormat[])
    : [];

  return {
    enabled,
    repo,
    includeKeywords: Array.isArray(obj.includeKeywords)
      ? obj.includeKeywords.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 12)
      : [],
    excludeKeywords: Array.isArray(obj.excludeKeywords)
      ? obj.excludeKeywords.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 12)
      : [],
    includeFormats:
      includeFormats.length > 0 ? includeFormats : [...DEFAULT_SYNC_FORMATS],
    includePrereleases: Boolean(obj.includePrereleases),
    maxReleases: Math.max(1, Math.min(Number(obj.maxReleases || 5), 12)),
  };
}

export function normalizePlatformList(
  platforms: unknown,
  releases?: Array<{ platform?: string }>
): PlatformId[] {
  const seen = new Set<PlatformId>();
  const add = (p: unknown) => {
    const clean = String(p || "").trim().toLowerCase() as PlatformId;
    if (VALID_PLATFORMS.has(clean)) seen.add(clean);
  };
  if (Array.isArray(platforms)) {
    for (const p of platforms) add(p);
  }
  if (Array.isArray(releases)) {
    for (const r of releases) add(r?.platform);
  }
  return Array.from(seen);
}

export function normalizeReleaseNotesMap(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim().replace(/^v/i, "");
    const cleanVal = typeof v === "string" ? v.trim() : "";
    if (cleanKey && cleanVal) {
      out[cleanKey] = cleanVal.slice(0, 12_000);
    }
  }
  return out;
}

export function safeReleaseCountKey(releaseId: string): string {
  return releaseId.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 80);
}

export function serializeRelease(
  raw: Record<string, unknown>,
  includeRawUrl: boolean,
  releaseDownloadCounts?: Record<string, number>
): ReleaseBuildDTO {
  const plat = String(raw.platform || "other").toLowerCase() as PlatformId;
  const fmt = String(raw.fileFormat || "other").toLowerCase() as FileFormat;
  const arch = String(raw.arch || "universal").toLowerCase() as CpuArch;
  const fileName = String(raw.fileName || "download-file").trim();
  const id = String(raw.id || "");
  const url =
    typeof raw.downloadUrl === "string" &&
    /^https?:\/\//i.test(raw.downloadUrl.trim())
      ? raw.downloadUrl.trim()
      : "";

  const edition =
    typeof raw.edition === "string" && raw.edition.trim()
      ? raw.edition.trim()
      : detectEditionFromFilename(fileName);

  const countFromMap =
    releaseDownloadCounts && id
      ? Number(releaseDownloadCounts[safeReleaseCountKey(id)] || 0)
      : 0;
  const downloadCount = Math.max(Number(raw.downloadCount || 0), countFromMap);

  return {
    id,
    version: String(raw.version || "1.0.0").trim().replace(/^v/i, ""),
    platform: VALID_PLATFORMS.has(plat) ? plat : "other",
    fileFormat: VALID_FORMATS.has(fmt) ? fmt : "other",
    arch: VALID_ARCHS.has(arch) ? arch : "universal",
    edition,
    fileName,
    fileSize: String(raw.fileSize || "—").trim(),
    sha256:
      typeof raw.sha256 === "string" && raw.sha256.trim()
        ? raw.sha256.trim()
        : null,
    minOsVersion:
      typeof raw.minOsVersion === "string" && raw.minOsVersion.trim()
        ? raw.minOsVersion.trim()
        : null,
    changelog: String(raw.changelog || "").trim(),
    isLatest: raw.isLatest !== false,
    isPrerelease: Boolean(raw.isPrerelease),
    downloadCount,
    source: raw.source === "github" ? "github" : "manual",
    hasDownloadUrl: Boolean(url),
    ...(includeRawUrl && url ? { downloadUrl: url } : {}),
    createdAt: raw.createdAt
      ? new Date(raw.createdAt as string | Date).toISOString()
      : new Date().toISOString(),
  };
}

export function serializeApkApp(
  doc: Document,
  opts?: { includeRawUrls?: boolean }
): ApkAppDTO {
  const includeRawUrls = Boolean(opts?.includeRawUrls);
  const countMap =
    doc.releaseDownloadCounts && typeof doc.releaseDownloadCounts === "object"
      ? (doc.releaseDownloadCounts as Record<string, number>)
      : {};
  const rawReleases = Array.isArray(doc.releases)
    ? (doc.releases as Array<Record<string, unknown>>)
    : [];
  const releases = rawReleases.map((r) =>
    serializeRelease(r, includeRawUrls, countMap)
  );

  // Merge stored releaseNotes map + fallback from any legacy per-release changelog
  const releaseNotes = normalizeReleaseNotesMap(doc.releaseNotes);
  for (const r of releases) {
    if (r.changelog && !releaseNotes[r.version]) {
      releaseNotes[r.version] = r.changelog;
    }
  }

  const availablePlatforms = normalizePlatformList(
    doc.availablePlatforms,
    releases
  );
  const editions = Array.from(
    new Set(releases.map((r) => r.edition).filter(Boolean))
  ).sort((a, b) => (a === "Standard" ? -1 : b === "Standard" ? 1 : a.localeCompare(b)));

  const screenshots = Array.isArray(doc.screenshots)
    ? doc.screenshots
        .map((s) => String(s || "").trim())
        .filter((s) => /^https?:\/\//i.test(s))
        .slice(0, 6)
    : [];

  return {
    id: String(doc._id || doc.slug),
    slug: String(doc.slug || ""),
    name: String(doc.name || "SSE App").trim(),
    tagline: String(doc.tagline || "").trim(),
    description: String(doc.description || "").trim(),
    category: String(doc.category || "SSE App").trim(),
    accent:
      typeof doc.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(doc.accent)
        ? doc.accent
        : "#10b981",
    icon:
      typeof doc.icon === "string" && /^https?:\/\//i.test(doc.icon.trim())
        ? doc.icon.trim()
        : null,
    iconSvg: sanitizeInlineSvg(doc.iconSvg),
    websiteUrl:
      typeof doc.websiteUrl === "string" &&
      /^https?:\/\//i.test(doc.websiteUrl.trim())
        ? doc.websiteUrl.trim()
        : null,
    githubUrl:
      typeof doc.githubUrl === "string" &&
      /^https?:\/\//i.test(doc.githubUrl.trim())
        ? doc.githubUrl.trim()
        : null,
    screenshots,
    githubSync: normalizeGitHubSyncConfig(doc.githubSync),
    lastSyncedAt:
      typeof doc.lastSyncedAt === "string" ? doc.lastSyncedAt : null,
    syncError: null,
    availablePlatforms,
    editions,
    releaseNotes,
    releases,
    featured: Boolean(doc.featured),
    published: doc.published !== false,
    totalDownloads: Number(doc.totalDownloads || 0),
    sortOrder: Number(doc.sortOrder ?? 100),
    createdAt: doc.createdAt
      ? new Date(doc.createdAt as string | Date).toISOString()
      : new Date().toISOString(),
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt as string | Date).toISOString()
      : new Date().toISOString(),
  };
}

/**
 * Hydrates an app with live auto-fetched GitHub Releases (when githubSync.enabled === true),
 * merging with any manual releases without bloating MongoDB.
 */
async function hydrateWithGitHubSync(
  app: ApkAppDTO,
  rawCountMap: Record<string, number>,
  opts?: { includeRawUrls?: boolean; forceRefresh?: boolean; skipLiveSync?: boolean }
): Promise<ApkAppDTO> {
  if (opts?.skipLiveSync || !app.githubSync?.enabled || !app.githubSync.repo) {
    return app;
  }

  // Build normalized count map keyed by raw release id
  const remappedCounts: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawCountMap)) {
    remappedCounts[k] = Number(v || 0);
  }

  const synced = await syncAppReleasesFromGitHub({
    config: app.githubSync,
    includeRawUrls: Boolean(opts?.includeRawUrls),
    releaseDownloadCounts: remappedCounts,
    forceRefresh: Boolean(opts?.forceRefresh),
  });

  // Merge synced GitHub builds (with download counts mapped via safeReleaseCountKey) + any manual builds
  const ghReleases = synced.releases.map((r) => ({
    ...r,
    downloadCount: Math.max(
      r.downloadCount,
      Number(remappedCounts[safeReleaseCountKey(r.id)] || 0)
    ),
  }));
  const manualReleases = app.releases.filter((r) => r.source !== "github");
  const seenIds = new Set(ghReleases.map((r) => r.id));
  const mergedReleases = [
    ...ghReleases,
    ...manualReleases.filter((r) => !seenIds.has(r.id)),
  ];

  const mergedNotes: Record<string, string> = {
    ...app.releaseNotes,
    ...synced.releaseNotes,
  };

  const availablePlatforms = normalizePlatformList(
    app.availablePlatforms,
    mergedReleases
  );
  const editions = Array.from(
    new Set(mergedReleases.map((r) => r.edition).filter(Boolean))
  ).sort((a, b) => (a === "Standard" ? -1 : b === "Standard" ? 1 : a.localeCompare(b)));

  return {
    ...app,
    releases: mergedReleases,
    releaseNotes: mergedNotes,
    availablePlatforms,
    editions,
    lastSyncedAt: synced.syncedAt,
    syncError: synced.error,
  };
}

export async function ensureSeededApps(): Promise<void> {
  if (globalThis._sseApkSeeded || !isMongoConfigured()) return;
  try {
    const { apps } = await getApkCollections();
    const count = await apps.estimatedDocumentCount();
    if (count === 0) {
      const now = new Date();
      await apps.bulkWrite(
        SEED_APK_APPS.map((item) => ({
          updateOne: {
            filter: { slug: item.slug },
            update: {
              $setOnInsert: {
                ...item,
                screenshots: [],
                githubSync: null,
                releaseNotes: {},
                releaseDownloadCounts: {},
                createdAt: now,
                updatedAt: now,
              },
            },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    globalThis._sseApkSeeded = true;
  } catch {
    /* non-fatal fallback */
  }
}

function getFallbackApps(includeRawUrls: boolean): ApkAppDTO[] {
  const now = new Date().toISOString();
  return SEED_APK_APPS.map((item) =>
    serializeApkApp(
      {
        _id: item.slug,
        ...item,
        screenshots: [],
        githubSync: null,
        releaseNotes: {},
        createdAt: now,
        updatedAt: now,
      },
      { includeRawUrls }
    )
  );
}

export async function listApkApps(opts?: {
  includeUnpublished?: boolean;
  includeRawUrls?: boolean;
  forceRefresh?: boolean;
  skipLiveSync?: boolean;
}): Promise<ApkAppDTO[]> {
  const includeRawUrls = Boolean(opts?.includeRawUrls);
  if (!isMongoConfigured()) {
    return getFallbackApps(includeRawUrls);
  }

  try {
    await ensureSeededApps();
    const { apps } = await getApkCollections();
    const filter = opts?.includeUnpublished ? {} : { published: { $ne: false } };
    const docs = await apps
      .find(filter)
      .sort({ featured: -1, sortOrder: 1, updatedAt: -1 })
      .limit(100)
      .toArray();

    return Promise.all(
      docs.map((d) => {
        const base = serializeApkApp(d, { includeRawUrls });
        const countMap =
          d.releaseDownloadCounts && typeof d.releaseDownloadCounts === "object"
            ? (d.releaseDownloadCounts as Record<string, number>)
            : {};
        return hydrateWithGitHubSync(base, countMap, {
          includeRawUrls,
          forceRefresh: opts?.forceRefresh,
          skipLiveSync: opts?.skipLiveSync,
        });
      })
    );
  } catch {
    return getFallbackApps(includeRawUrls);
  }
}

export async function getApkAppBySlug(
  slug: string,
  opts?: {
    includeUnpublished?: boolean;
    includeRawUrls?: boolean;
    forceRefresh?: boolean;
    skipLiveSync?: boolean;
  }
): Promise<ApkAppDTO | null> {
  const clean = slugifyApp(slug);
  if (!clean) return null;
  const includeRawUrls = Boolean(opts?.includeRawUrls);

  if (!isMongoConfigured()) {
    return getFallbackApps(includeRawUrls).find((a) => a.slug === clean) || null;
  }

  try {
    await ensureSeededApps();
    const { apps } = await getApkCollections();
    const filter: Record<string, unknown> = { slug: clean };
    if (!opts?.includeUnpublished) filter.published = { $ne: false };
    const doc = await apps.findOne(filter);
    if (!doc) return null;
    const base = serializeApkApp(doc, { includeRawUrls });
    const countMap =
      doc.releaseDownloadCounts && typeof doc.releaseDownloadCounts === "object"
        ? (doc.releaseDownloadCounts as Record<string, number>)
        : {};
    return hydrateWithGitHubSync(base, countMap, {
      includeRawUrls,
      forceRefresh: opts?.forceRefresh,
      skipLiveSync: opts?.skipLiveSync,
    });
  } catch {
    return getFallbackApps(includeRawUrls).find((a) => a.slug === clean) || null;
  }
}
