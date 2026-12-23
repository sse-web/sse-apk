import type { Document } from "mongodb";
import {
  normalizeGitHubRepoSlug,
  syncAppReleasesFromGitHub,
} from "./github-sync";
import { getApkCollections, isMongoConfigured } from "./mongodb";
import {
  DEFAULT_ORG_NAME,
  DEFAULT_ORG_SLUG,
  ensureDefaultOrgAndMigrateApps,
} from "./orgs-store";
import {
  DEFAULT_SYNC_FORMATS,
  compareVersionsDesc,
  detectEditionFromFilename,
  isFilenameDeprecated,
  versionMatchesDeprecationRule,
} from "./platforms";
import { SEED_APK_APPS } from "./seed-apps";
import type {
  ApkAppDTO,
  ApprovalStatus,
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

const LEGACY_ORG_SLUGS = new Set(["", "sse-world-labs", "sse-developers"]);
const LEGACY_DEV_NAMES = new Set(["", "SSE World Labs", "SSE Developers"]);

export function slugifyApp(raw: string): string {
  return (raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function sanitizeIconUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 2048) {
    return trimmed;
  }
  if (
    /^data:image\/(png|webp|jpeg|jpg|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed
    ) &&
    trimmed.length <= 350_000
  ) {
    return trimmed;
  }
  return null;
}

export function sanitizeScreenshotUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 2048) {
    return trimmed;
  }
  if (
    /^data:image\/(png|webp|jpeg|jpg|gif);base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed
    ) &&
    trimmed.length <= 950_000
  ) {
    return trimmed;
  }
  return null;
}

export function sanitizeInlineSvg(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("<svg") || !trimmed.endsWith("</svg>")) return null;
  if (/<script|on\w+\s*=|javascript:/i.test(trimmed)) return null;
  return trimmed.slice(0, 12_000);
}

export function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item || "").trim().slice(0, 32);
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  }
  return out.slice(0, 12);
}

export function normalizeApprovalStatus(raw: unknown): ApprovalStatus {
  const clean = String(raw || "").trim().toLowerCase();
  if (clean === "pending" || clean === "rejected" || clean === "approved") {
    return clean;
  }
  return "approved";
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
      ? obj.includeKeywords
          .map((s) => String(s || "").trim())
          .filter(Boolean)
          .slice(0, 12)
      : [],
    excludeKeywords: Array.isArray(obj.excludeKeywords)
      ? obj.excludeKeywords
          .map((s) => String(s || "").trim())
          .filter(Boolean)
          .slice(0, 12)
      : [],
    includeFormats:
      includeFormats.length > 0 ? includeFormats : [...DEFAULT_SYNC_FORMATS],
    includePrereleases: Boolean(obj.includePrereleases),
    maxReleases:
      obj.maxReleases === undefined || obj.maxReleases === null
        ? 0
        : Math.max(0, Math.min(Number(obj.maxReleases) || 0, 500)),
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

export function normalizeDeprecatedVersions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item || "").trim().replace(/^v/i, "");
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean.slice(0, 40));
    }
  }
  return out.slice(0, 100);
}

export function normalizeDeprecatedReleaseIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = String(item || "").trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean.slice(0, 80));
    }
  }
  return out.slice(0, 200);
}

export function normalizeDeprecationReasons(
  raw: unknown
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim().replace(/^v/i, "");
    const cleanVal = typeof v === "string" ? v.trim() : "";
    if (cleanKey && cleanVal) {
      out[cleanKey] = cleanVal.slice(0, 300);
    }
  }
  return out;
}

export function safeReleaseCountKey(releaseId: string): string {
  return releaseId.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 80);
}

/**
 * Picks release notes from the truly most recent release (sorted by release timestamp descending,
 * then semantic version descending) — never object insertion order.
 */
export function pickLatestReleaseNote(
  releases: ReleaseBuildDTO[],
  releaseNotes: Record<string, string>
): { version: string; note: string } | null {
  const versionMeta = new Map<
    string,
    { time: number; isLatest: boolean; isDeprecated: boolean; isPrerelease: boolean }
  >();

  for (const r of releases) {
    const ver = r.version.trim().replace(/^v/i, "");
    if (!ver) continue;
    const t = Date.parse(r.createdAt || "") || 0;
    const prev = versionMeta.get(ver);
    if (!prev) {
      versionMeta.set(ver, {
        time: t,
        isLatest: r.isLatest,
        isDeprecated: r.isDeprecated,
        isPrerelease: r.isPrerelease,
      });
    } else {
      prev.time = Math.max(prev.time, t);
      prev.isLatest = prev.isLatest || r.isLatest;
      prev.isDeprecated = prev.isDeprecated && r.isDeprecated;
      prev.isPrerelease = prev.isPrerelease && r.isPrerelease;
    }
  }

  const orderedFromReleases = Array.from(versionMeta.entries()).sort((a, b) => {
    if (a[1].isLatest !== b[1].isLatest) return a[1].isLatest ? -1 : 1;
    if (a[1].isDeprecated !== b[1].isDeprecated) return a[1].isDeprecated ? 1 : -1;
    if (b[1].time !== a[1].time) return b[1].time - a[1].time;
    return compareVersionsDesc(a[0], b[0]);
  });

  for (const [ver] of orderedFromReleases) {
    const note = (releaseNotes[ver] || "").trim();
    if (note) return { version: ver, note };
  }

  // Fallback: sort keys in releaseNotes by semantic version descending
  const sortedKeys = Object.keys(releaseNotes).sort(compareVersionsDesc);
  for (const ver of sortedKeys) {
    const note = (releaseNotes[ver] || "").trim();
    if (note) return { version: ver, note };
  }

  return null;
}

/**
 * Enforces two strict invariants across all releases of an app:
 * 1) Deprecated flags/reasons from app-level deprecatedVersions & deprecatedReleaseIds are applied.
 * 2) ONLY the single newest non-prerelease, non-deprecated release version has isLatest = true.
 *    All older versions, pre-releases, and deprecated versions have isLatest = false.
 */
export function applyReleaseStatusRules(
  releases: ReleaseBuildDTO[],
  deprecatedVersions: string[],
  deprecatedReleaseIds: string[],
  deprecationReasons: Record<string, string>
): ReleaseBuildDTO[] {
  const normalizedDepRules = deprecatedVersions
    .map((v) => v.trim().replace(/^v/i, ""))
    .filter(Boolean);
  const depIdSet = new Set(deprecatedReleaseIds.map((id) => id.trim()));

  const withDep = releases.map((r) => {
    const verClean = (r.version || "").trim().replace(/^v/i, "");
    const verLow = verClean.toLowerCase();
    const matchedRule = normalizedDepRules.find((rule) =>
      versionMatchesDeprecationRule(verClean, rule)
    );
    const isDeprecated =
      Boolean(r.isDeprecated) ||
      Boolean(matchedRule) ||
      depIdSet.has(r.id) ||
      isFilenameDeprecated(r.fileName);

    const reason = isDeprecated
      ? r.deprecationReason ||
        deprecationReasons[r.id] ||
        deprecationReasons[verClean] ||
        deprecationReasons[verLow] ||
        (matchedRule
          ? deprecationReasons[matchedRule] ||
            deprecationReasons[matchedRule.toLowerCase()]
          : null) ||
        (matchedRule && /[x*]/i.test(matchedRule)
          ? `Blocked by deprecation rule v${matchedRule}`
          : null)
      : null;

    return {
      ...r,
      isDeprecated,
      deprecationReason: reason,
      isLatest: false,
    };
  });

  const stableCandidates = withDep.filter(
    (r) => !r.isPrerelease && !r.isDeprecated
  );

  let latestVersion: string | null = null;
  if (stableCandidates.length > 0) {
    const verTimestamps = new Map<string, number>();
    for (const r of stableCandidates) {
      const t = Date.parse(r.createdAt || "") || 0;
      const prev = verTimestamps.get(r.version) ?? -1;
      if (t > prev) {
        verTimestamps.set(r.version, t);
      }
    }
    const sortedVersions = Array.from(verTimestamps.entries()).sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return compareVersionsDesc(a[0], b[0]);
    });
    latestVersion = sortedVersions[0]?.[0] || null;
  }

  return withDep.map((r) => ({
    ...r,
    isLatest:
      Boolean(latestVersion) &&
      !r.isDeprecated &&
      !r.isPrerelease &&
      r.version === latestVersion,
  }));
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

  const isDeprecated =
    Boolean(raw.isDeprecated) || isFilenameDeprecated(fileName);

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
    isLatest: false,
    isPrerelease: Boolean(raw.isPrerelease),
    isDeprecated,
    deprecationReason:
      typeof raw.deprecationReason === "string" && raw.deprecationReason.trim()
        ? raw.deprecationReason.trim().slice(0, 300)
        : null,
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
  const deprecatedVersions = normalizeDeprecatedVersions(doc.deprecatedVersions);
  const deprecatedReleaseIds = normalizeDeprecatedReleaseIds(
    doc.deprecatedReleaseIds
  );
  const deprecationReasons = normalizeDeprecationReasons(doc.deprecationReasons);

  const rawReleases = Array.isArray(doc.releases)
    ? (doc.releases as Array<Record<string, unknown>>)
    : [];
  const releases = applyReleaseStatusRules(
    rawReleases.map((r) => serializeRelease(r, includeRawUrls, countMap)),
    deprecatedVersions,
    deprecatedReleaseIds,
    deprecationReasons
  );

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
  ).sort((a, b) =>
    a === "Standard" ? -1 : b === "Standard" ? 1 : a.localeCompare(b)
  );

  const screenshots = Array.isArray(doc.screenshots)
    ? doc.screenshots
        .map((s) => sanitizeScreenshotUrl(s))
        .filter((s): s is string => Boolean(s))
        .slice(0, 8)
    : [];

  const createdIso = doc.createdAt
    ? new Date(doc.createdAt as string | Date).toISOString()
    : new Date().toISOString();

  const rawOrgSlug =
    typeof doc.organizationSlug === "string"
      ? slugifyApp(doc.organizationSlug)
      : "";
  const rawDevName =
    typeof doc.developerName === "string" ? doc.developerName.trim() : "";

  const organizationSlug = LEGACY_ORG_SLUGS.has(rawOrgSlug)
    ? DEFAULT_ORG_SLUG
    : rawOrgSlug;
  const developerName =
    LEGACY_ORG_SLUGS.has(rawOrgSlug) && LEGACY_DEV_NAMES.has(rawDevName)
      ? DEFAULT_ORG_NAME
      : rawDevName && !LEGACY_DEV_NAMES.has(rawDevName)
        ? rawDevName
        : DEFAULT_ORG_NAME;

  const storedWhatsNew =
    typeof doc.whatsNew === "string" ? doc.whatsNew.trim() : "";
  const fallbackLatest = pickLatestReleaseNote(releases, releaseNotes);

  const releasedAt =
    typeof doc.releasedAt === "string" && doc.releasedAt.trim()
      ? doc.releasedAt.trim()
      : createdIso.slice(0, 10);

  return {
    id: String(doc._id || doc.slug),
    slug: String(doc.slug || ""),
    name: String(doc.name || "SSE App").trim(),
    tagline: String(doc.tagline || "").trim(),
    description: String(doc.description || "").trim(),
    whatsNew: storedWhatsNew || fallbackLatest?.note || "",
    category: String(doc.category || "SSE App").trim(),
    packageName:
      typeof doc.packageName === "string" && doc.packageName.trim()
        ? doc.packageName.trim()
        : null,
    minAndroidVersion:
      typeof doc.minAndroidVersion === "string" && doc.minAndroidVersion.trim()
        ? doc.minAndroidVersion.trim()
        : null,
    developerName,
    organizationSlug,
    ownerUserId:
      typeof doc.ownerUserId === "string" && doc.ownerUserId.trim()
        ? doc.ownerUserId.trim()
        : null,
    ownerUsername:
      typeof doc.ownerUsername === "string" && doc.ownerUsername.trim()
        ? doc.ownerUsername.trim()
        : null,
    approvalStatus: normalizeApprovalStatus(doc.approvalStatus),
    approvalNote:
      typeof doc.approvalNote === "string" && doc.approvalNote.trim()
        ? doc.approvalNote.trim()
        : null,
    approvedBy:
      typeof doc.approvedBy === "string" && doc.approvedBy.trim()
        ? doc.approvedBy.trim()
        : null,
    approvedAt:
      typeof doc.approvedAt === "string" && doc.approvedAt.trim()
        ? doc.approvedAt.trim()
        : null,
    contentRating:
      typeof doc.contentRating === "string" && doc.contentRating.trim()
        ? doc.contentRating.trim()
        : "Everyone",
    releasedAt,
    tags: normalizeTags(doc.tags),
    recommended: Boolean(doc.recommended),
    accent:
      typeof doc.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(doc.accent)
        ? doc.accent
        : "#10b981",
    icon: sanitizeIconUrl(doc.icon),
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
    deprecatedVersions,
    deprecatedReleaseIds,
    deprecationReasons,
    releases,
    featured: Boolean(doc.featured),
    published: doc.published !== false,
    totalDownloads: Number(doc.totalDownloads || 0),
    sortOrder: Number(doc.sortOrder ?? 100),
    createdAt: createdIso,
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
  opts?: {
    includeRawUrls?: boolean;
    forceRefresh?: boolean;
    skipLiveSync?: boolean;
    includePrereleasesOverride?: boolean;
    fetchAllReleases?: boolean;
  }
): Promise<ApkAppDTO> {
  if (opts?.skipLiveSync || !app.githubSync?.enabled || !app.githubSync.repo) {
    return app;
  }

  const remappedCounts: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawCountMap)) {
    remappedCounts[k] = Number(v || 0);
  }

  const synced = await syncAppReleasesFromGitHub({
    config: app.githubSync,
    includeRawUrls: Boolean(opts?.includeRawUrls),
    releaseDownloadCounts: remappedCounts,
    forceRefresh: Boolean(opts?.forceRefresh),
    includePrereleasesOverride: opts?.includePrereleasesOverride,
    fetchAllReleases: opts?.fetchAllReleases,
    deprecatedVersions: app.deprecatedVersions,
    deprecatedReleaseIds: app.deprecatedReleaseIds,
    deprecationReasons: app.deprecationReasons,
  });

  const ghReleases = synced.releases.map((r) => ({
    ...r,
    downloadCount: Math.max(
      r.downloadCount,
      Number(remappedCounts[safeReleaseCountKey(r.id)] || 0)
    ),
  }));
  const manualReleases = app.releases.filter((r) => r.source !== "github");
  const seenIds = new Set(ghReleases.map((r) => r.id));
  const mergedReleases = applyReleaseStatusRules(
    [...ghReleases, ...manualReleases.filter((r) => !seenIds.has(r.id))],
    app.deprecatedVersions,
    app.deprecatedReleaseIds,
    app.deprecationReasons
  );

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
  ).sort((a, b) =>
    a === "Standard" ? -1 : b === "Standard" ? 1 : a.localeCompare(b)
  );

  const latestPicked = pickLatestReleaseNote(mergedReleases, mergedNotes);

  return {
    ...app,
    whatsNew: app.whatsNew || latestPicked?.note || "",
    releases: mergedReleases,
    releaseNotes: mergedNotes,
    availablePlatforms,
    editions,
    lastSyncedAt: synced.syncedAt,
    syncError: synced.error,
  };
}

export async function ensureSeededApps(): Promise<void> {
  if (!isMongoConfigured()) return;
  await ensureDefaultOrgAndMigrateApps();
  if (globalThis._sseApkSeeded) return;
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
                developerName: DEFAULT_ORG_NAME,
                organizationSlug: DEFAULT_ORG_SLUG,
                approvalStatus: "approved",
                whatsNew: "",
                contentRating: "Everyone",
                releasedAt: now.toISOString().slice(0, 10),
                tags: [],
                recommended: false,
                screenshots: [],
                githubSync: null,
                releaseNotes: {},
                deprecatedVersions: [],
                deprecatedReleaseIds: [],
                deprecationReasons: {},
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
        developerName: DEFAULT_ORG_NAME,
        organizationSlug: DEFAULT_ORG_SLUG,
        approvalStatus: "approved",
        screenshots: [],
        githubSync: null,
        releaseNotes: {},
        deprecatedVersions: [],
        deprecatedReleaseIds: [],
        deprecationReasons: {},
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
  includePrereleasesOverride?: boolean;
  fetchAllReleases?: boolean;
  organizationSlug?: string;
  ownerUserId?: string;
}): Promise<ApkAppDTO[]> {
  const includeRawUrls = Boolean(opts?.includeRawUrls);
  if (!isMongoConfigured()) {
    let fallback = getFallbackApps(includeRawUrls);
    if (opts?.organizationSlug) {
      const target = slugifyApp(opts.organizationSlug);
      fallback = fallback.filter((a) => a.organizationSlug === target);
    }
    return fallback;
  }

  try {
    await ensureSeededApps();
    const { apps } = await getApkCollections();
    const filter: Record<string, unknown> = {};
    if (!opts?.includeUnpublished) {
      filter.published = { $ne: false };
      filter.$or = [
        { approvalStatus: "approved" },
        { approvalStatus: { $exists: false } },
        { approvalStatus: null },
      ];
    }
    if (opts?.organizationSlug) {
      filter.organizationSlug = slugifyApp(opts.organizationSlug);
    }
    if (opts?.ownerUserId) {
      filter.ownerUserId = opts.ownerUserId;
    }

    const docs = await apps
      .find(filter)
      .sort({ featured: -1, recommended: -1, sortOrder: 1, updatedAt: -1 })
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
          includePrereleasesOverride: opts?.includePrereleasesOverride,
          fetchAllReleases: opts?.fetchAllReleases,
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
    includePrereleasesOverride?: boolean;
    fetchAllReleases?: boolean;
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
    if (!opts?.includeUnpublished) {
      filter.published = { $ne: false };
      filter.$or = [
        { approvalStatus: "approved" },
        { approvalStatus: { $exists: false } },
        { approvalStatus: null },
      ];
    }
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
      includePrereleasesOverride: opts?.includePrereleasesOverride,
      fetchAllReleases: opts?.fetchAllReleases,
    });
  } catch {
    return getFallbackApps(includeRawUrls).find((a) => a.slug === clean) || null;
  }
}
