import type { Document } from "mongodb";
import { getApkCollections, isMongoConfigured } from "./mongodb";
import { SEED_APK_APPS } from "./seed-apps";
import type {
  ApkAppDTO,
  CpuArch,
  FileFormat,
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

export function serializeRelease(
  raw: Record<string, unknown>,
  includeRawUrl: boolean
): ReleaseBuildDTO {
  const plat = String(raw.platform || "other").toLowerCase() as PlatformId;
  const fmt = String(raw.fileFormat || "other").toLowerCase() as FileFormat;
  const arch = String(raw.arch || "universal").toLowerCase() as CpuArch;
  const url =
    typeof raw.downloadUrl === "string" &&
    /^https?:\/\//i.test(raw.downloadUrl.trim())
      ? raw.downloadUrl.trim()
      : "";

  return {
    id: String(raw.id || ""),
    version: String(raw.version || "1.0.0").trim(),
    platform: VALID_PLATFORMS.has(plat) ? plat : "other",
    fileFormat: VALID_FORMATS.has(fmt) ? fmt : "other",
    arch: VALID_ARCHS.has(arch) ? arch : "universal",
    fileName: String(raw.fileName || "download-file").trim(),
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
    downloadCount: Number(raw.downloadCount || 0),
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
  const rawReleases = Array.isArray(doc.releases)
    ? (doc.releases as Array<Record<string, unknown>>)
    : [];
  const releases = rawReleases.map((r) => serializeRelease(r, includeRawUrls));
  const availablePlatforms = normalizePlatformList(
    doc.availablePlatforms,
    releases
  );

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
    availablePlatforms,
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
      { _id: item.slug, ...item, screenshots: [], createdAt: now, updatedAt: now },
      { includeRawUrls }
    )
  );
}

export async function listApkApps(opts?: {
  includeUnpublished?: boolean;
  includeRawUrls?: boolean;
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
    return docs.map((d) => serializeApkApp(d, { includeRawUrls }));
  } catch {
    return getFallbackApps(includeRawUrls);
  }
}

export async function getApkAppBySlug(
  slug: string,
  opts?: { includeUnpublished?: boolean; includeRawUrls?: boolean }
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
    return doc ? serializeApkApp(doc, { includeRawUrls }) : null;
  } catch {
    return getFallbackApps(includeRawUrls).find((a) => a.slug === clean) || null;
  }
}
