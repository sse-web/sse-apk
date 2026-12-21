import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  listApkApps,
  normalizeDeprecatedReleaseIds,
  normalizeDeprecatedVersions,
  normalizeDeprecationReasons,
  normalizeGitHubSyncConfig,
  normalizePlatformList,
  normalizeReleaseNotesMap,
  sanitizeIconUrl,
  sanitizeInlineSvg,
  slugifyApp,
} from "@/lib/apps-store";
import { invalidateGitHubRepoCache } from "@/lib/github-sync";
import { getApkCollections } from "@/lib/mongodb";
import { detectEditionFromFilename } from "@/lib/platforms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

const formatEnum = z.enum([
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

const releaseSchema = z.object({
  id: z.string().trim().max(80).optional(),
  version: z.string().trim().min(1).max(40),
  platform: z.enum(["android", "windows", "macos", "linux", "ios", "other"]),
  fileFormat: formatEnum,
  arch: z
    .enum(["universal", "x64", "arm64", "x86", "armeabi-v7a"])
    .default("universal"),
  edition: z.string().trim().max(40).optional().default(""),
  fileName: z.string().trim().min(1).max(180),
  fileSize: z.string().trim().max(40).default("—"),
  sha256: z.string().trim().max(128).optional().nullable(),
  minOsVersion: z.string().trim().max(80).optional().nullable(),
  changelog: z.string().trim().max(8000).optional().default(""),
  isLatest: z.boolean().optional().default(false),
  isPrerelease: z.boolean().optional().default(false),
  isDeprecated: z.boolean().optional().default(false),
  deprecationReason: z.string().trim().max(300).optional().nullable(),
  downloadCount: z.number().int().min(0).optional().default(0),
  source: z.enum(["github", "manual"]).optional().default("manual"),
  downloadUrl: z
    .string()
    .trim()
    .url("Each release must have a valid http(s):// download URL."),
  createdAt: z.string().optional(),
});

const githubSyncSchema = z
  .object({
    enabled: z.boolean().default(false),
    repo: z.string().trim().max(240).default(""),
    includeKeywords: z.array(z.string().trim().max(60)).max(12).default([]),
    excludeKeywords: z.array(z.string().trim().max(60)).max(12).default([]),
    includeFormats: z.array(formatEnum).max(13).default([]),
    includePrereleases: z.boolean().default(true),
    maxReleases: z.number().int().min(0).max(500).default(0),
  })
  .nullable()
  .optional();

const appBodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().max(64).optional(),
  tagline: z.string().trim().max(160).optional().default(""),
  description: z.string().trim().max(8000).optional().default(""),
  category: z.string().trim().min(1).max(40).optional().default("SSE App"),
  accent: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional()
    .default("#10b981"),
  icon: z
    .string()
    .trim()
    .max(350_000)
    .refine(
      (val) =>
        val === "" ||
        /^https?:\/\//i.test(val) ||
        /^data:image\/(png|webp|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(val),
      { message: "Logo must be an https:// image URL or a PNG/WebP/JPG upload." }
    )
    .optional(),
  iconSvg: z.string().trim().max(12_000).optional().or(z.literal("")),
  websiteUrl: z.string().trim().url().optional().or(z.literal("")),
  githubUrl: z.string().trim().url().optional().or(z.literal("")),
  screenshots: z.array(z.string().trim().url()).max(6).optional().default([]),
  githubSync: githubSyncSchema,
  releaseNotes: z.record(z.string(), z.string().max(12_000)).optional(),
  deprecatedVersions: z.array(z.string().trim().max(40)).max(100).optional(),
  deprecatedReleaseIds: z.array(z.string().trim().max(80)).max(200).optional(),
  deprecationReasons: z.record(z.string(), z.string().max(300)).optional(),
  availablePlatforms: z
    .array(z.enum(["android", "windows", "macos", "linux", "ios", "other"]))
    .optional()
    .default([]),
  releases: z.array(releaseSchema).max(60).optional().default([]),
  featured: z.boolean().optional().default(false),
  published: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(1).max(999).optional().default(100),
});

/**
 * Deduplicates giant changelogs across multiple files of the same version so
 * MongoDB documents stay small and clean.
 */
function compactReleasesAndNotes(
  rawReleases: Array<z.infer<typeof releaseSchema>>,
  existingNotes: Record<string, string>,
  slug: string,
  now: Date
) {
  const releaseNotes = normalizeReleaseNotesMap(existingNotes);
  const manualOnly = rawReleases.filter((r) => r.source !== "github");

  const releases = manualOnly.map((r) => {
    const cleanVer = r.version.trim().replace(/^v/i, "");
    const rawCl = (r.changelog || "").trim();
    if (rawCl && !releaseNotes[cleanVer]) {
      releaseNotes[cleanVer] = rawCl.slice(0, 12_000);
    }
    return {
      ...r,
      version: cleanVer,
      edition: r.edition?.trim() || detectEditionFromFilename(r.fileName),
      id:
        r.id?.trim() ||
        `${slug}-${r.platform}-${crypto.randomBytes(3).toString("hex")}`,
      sha256: r.sha256 || null,
      minOsVersion: r.minOsVersion || null,
      isDeprecated: Boolean(r.isDeprecated),
      deprecationReason: r.deprecationReason?.trim() || null,
      changelog:
        rawCl && rawCl === releaseNotes[cleanVer] ? "" : rawCl.slice(0, 600),
      source: "manual" as const,
      createdAt: r.createdAt || now.toISOString(),
    };
  });

  return { releases, releaseNotes };
}

export async function GET() {
  const sess = await getSession();
  if (!sess || !sess.user.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403, headers: NO_CACHE }
    );
  }
  const apps = await listApkApps({
    includeUnpublished: true,
    includeRawUrls: true,
    includePrereleasesOverride: true,
  });
  const categories = Array.from(
    new Set(apps.map((a) => a.category).filter(Boolean))
  ).sort();
  return NextResponse.json({ apps, categories }, { headers: NO_CACHE });
}

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess || !sess.user.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403, headers: NO_CACHE }
    );
  }

  const raw = await req.json().catch(() => null);
  const parsed = appBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid app payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const d = parsed.data;
  const slug = slugifyApp(d.slug || d.name);
  if (slug.length < 2) {
    return NextResponse.json(
      { error: "Slug must be at least 2 characters." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { apps } = await getApkCollections();
  const exists = await apps.findOne({ slug });
  if (exists) {
    return NextResponse.json(
      { error: `An app with slug "${slug}" already exists.` },
      { status: 409, headers: NO_CACHE }
    );
  }

  const now = new Date();
  const normalizedSync = normalizeGitHubSyncConfig(d.githubSync);
  const { releases, releaseNotes } = compactReleasesAndNotes(
    d.releases,
    d.releaseNotes || {},
    slug,
    now
  );

  if (!normalizedSync?.enabled && releases.length === 0) {
    return NextResponse.json(
      {
        error:
          "Enable GitHub Auto-Fetch OR add at least 1 downloadable release file.",
      },
      { status: 400, headers: NO_CACHE }
    );
  }

  const availablePlatforms = normalizePlatformList(
    d.availablePlatforms,
    releases
  );

  await apps.insertOne({
    slug,
    name: d.name,
    tagline: d.tagline || "",
    description: d.description || "",
    category: d.category || "SSE App",
    accent: d.accent,
    icon: sanitizeIconUrl(d.icon),
    iconSvg: sanitizeInlineSvg(d.iconSvg),
    websiteUrl: d.websiteUrl || null,
    githubUrl: d.githubUrl || null,
    screenshots: d.screenshots || [],
    githubSync: normalizedSync,
    releaseNotes,
    deprecatedVersions: normalizeDeprecatedVersions(d.deprecatedVersions || []),
    deprecatedReleaseIds: normalizeDeprecatedReleaseIds(
      d.deprecatedReleaseIds || []
    ),
    deprecationReasons: normalizeDeprecationReasons(d.deprecationReasons || {}),
    availablePlatforms,
    releases,
    releaseDownloadCounts: {},
    featured: d.featured,
    published: d.published,
    totalDownloads: 0,
    sortOrder: d.sortOrder,
    createdAt: now,
    updatedAt: now,
  });

  if (normalizedSync?.enabled) {
    invalidateGitHubRepoCache(normalizedSync.repo);
  }

  return NextResponse.json(
    { ok: true, slug },
    { status: 201, headers: NO_CACHE }
  );
}

export async function PATCH(req: Request) {
  const sess = await getSession();
  if (!sess || !sess.user.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403, headers: NO_CACHE }
    );
  }

  const raw = await req.json().catch(() => null);
  const patchSchema = appBodySchema.partial().extend({
    slug: z.string().trim().min(1),
  });
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const d = parsed.data;
  const slug = slugifyApp(d.slug);
  const { apps } = await getApkCollections();
  const existing = await apps.findOne({ slug });
  if (!existing) {
    return NextResponse.json(
      { error: "App not found." },
      { status: 404, headers: NO_CACHE }
    );
  }

  const now = new Date();
  const updates: Record<string, unknown> = { updatedAt: now };
  if (d.name !== undefined) updates.name = d.name;
  if (d.tagline !== undefined) updates.tagline = d.tagline;
  if (d.description !== undefined) updates.description = d.description;
  if (d.category !== undefined) updates.category = d.category;
  if (d.accent !== undefined) updates.accent = d.accent;
  if (d.icon !== undefined) updates.icon = sanitizeIconUrl(d.icon);
  if (d.iconSvg !== undefined) updates.iconSvg = sanitizeInlineSvg(d.iconSvg);
  if (d.websiteUrl !== undefined) updates.websiteUrl = d.websiteUrl || null;
  if (d.githubUrl !== undefined) updates.githubUrl = d.githubUrl || null;
  if (d.screenshots !== undefined) updates.screenshots = d.screenshots;
  if (d.featured !== undefined) updates.featured = d.featured;
  if (d.published !== undefined) updates.published = d.published;
  if (d.sortOrder !== undefined) updates.sortOrder = d.sortOrder;

  if (d.deprecatedVersions !== undefined) {
    updates.deprecatedVersions = normalizeDeprecatedVersions(
      d.deprecatedVersions
    );
  }
  if (d.deprecatedReleaseIds !== undefined) {
    updates.deprecatedReleaseIds = normalizeDeprecatedReleaseIds(
      d.deprecatedReleaseIds
    );
  }
  if (d.deprecationReasons !== undefined) {
    updates.deprecationReasons = normalizeDeprecationReasons(
      d.deprecationReasons
    );
  }

  if (d.githubSync !== undefined) {
    const normSync = normalizeGitHubSyncConfig(d.githubSync);
    updates.githubSync = normSync;
    if (normSync?.repo) invalidateGitHubRepoCache(normSync.repo);
  }

  let nextReleases = Array.isArray(existing.releases)
    ? (existing.releases as Array<Record<string, unknown>>)
    : [];

  if (d.releases !== undefined || d.releaseNotes !== undefined) {
    const compacted = compactReleasesAndNotes(
      d.releases || [],
      d.releaseNotes ??
        (existing.releaseNotes as Record<string, string> | undefined) ??
        {},
      slug,
      now
    );
    if (d.releases !== undefined) {
      nextReleases = compacted.releases;
      updates.releases = compacted.releases;
    }
    updates.releaseNotes = compacted.releaseNotes;
  }

  if (d.availablePlatforms !== undefined || d.releases !== undefined) {
    updates.availablePlatforms = normalizePlatformList(
      d.availablePlatforms ?? existing.availablePlatforms,
      nextReleases as Array<{ platform?: string }>
    );
  }

  await apps.updateOne({ slug }, { $set: updates });
  return NextResponse.json({ ok: true, slug }, { headers: NO_CACHE });
}

export async function DELETE(req: Request) {
  const sess = await getSession();
  if (!sess || !sess.user.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 403, headers: NO_CACHE }
    );
  }
  const { searchParams } = new URL(req.url);
  const slug = slugifyApp(searchParams.get("slug") || "");
  if (!slug) {
    return NextResponse.json(
      { error: "slug is required." },
      { status: 400, headers: NO_CACHE }
    );
  }
  const { apps } = await getApkCollections();
  await apps.deleteOne({ slug });
  return NextResponse.json({ ok: true }, { headers: NO_CACHE });
}
