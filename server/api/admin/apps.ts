import {
  defineEventHandler,
  getQuery,
  readBody,
  setHeader,
  setResponseStatus,
} from "h3";
import { z } from "zod";
import { getSession } from "../../utils/auth";
import {
  listApkApps,
  normalizeDeprecatedReleaseIds,
  normalizeDeprecatedVersions,
  normalizeDeprecationReasons,
  normalizeGitHubSyncConfig,
  normalizeReleaseNotesMap,
  normalizeTags,
  sanitizeIconUrl,
  sanitizeInlineSvg,
  sanitizeScreenshots,
  slugifyApp,
} from "../../utils/apps-store";
import { invalidateGitHubRepoCache } from "../../utils/github-sync";
import { getApkCollections, isMongoConfigured } from "../../utils/mongodb";
import { getDeveloperOrgByOwner } from "../../utils/orgs-store";
import { DEFAULT_SYNC_FORMATS } from "../../../shared/utils/platforms";

const FORMAT_ENUM = z.enum([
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
  id: z.string().trim().min(1).max(80).optional(),
  version: z.string().trim().min(1).max(40),
  platform: z.enum(["android", "windows", "macos", "linux", "ios", "other"]),
  fileFormat: FORMAT_ENUM,
  arch: z
    .enum(["universal", "arm64", "armeabi-v7a", "x64", "x86", "apple-silicon"])
    .default("universal"),
  edition: z.string().trim().min(1).max(40).optional().default("Standard"),
  fileName: z.string().trim().min(1).max(160),
  fileSize: z.string().trim().max(40).optional().default("—"),
  sha256: z.string().trim().max(128).nullable().optional(),
  minOsVersion: z.string().trim().max(60).nullable().optional(),
  changelog: z.string().trim().max(12_000).optional().default(""),
  isLatest: z.boolean().optional().default(false),
  isPrerelease: z.boolean().optional().default(false),
  isDeprecated: z.boolean().optional().default(false),
  deprecationReason: z.string().trim().max(300).nullable().optional(),
  downloadCount: z.number().int().min(0).optional().default(0),
  source: z.enum(["manual", "github"]).optional().default("manual"),
  downloadUrl: z.string().trim().url(),
  createdAt: z.string().optional(),
});

const githubSyncSchema = z
  .object({
    enabled: z.boolean().default(true),
    repo: z.string().trim().max(240),
    includeKeywords: z.array(z.string().trim().max(60)).max(20).default([]),
    excludeKeywords: z.array(z.string().trim().max(60)).max(20).default([]),
    includeFormats: z
      .array(FORMAT_ENUM)
      .max(15)
      .default([...DEFAULT_SYNC_FORMATS]),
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
  whatsNew: z.string().trim().max(6000).optional().default(""),
  packageName: z.string().trim().max(120).optional().or(z.literal("")),
  minAndroidVersion: z.string().trim().max(60).optional().or(z.literal("")),
  developerName: z.string().trim().max(80).optional().default("SSE World Labs"),
  contentRating: z.string().trim().max(40).optional().default("Everyone"),
  releasedAt: z.string().trim().max(40).optional().or(z.literal("")),
  tags: z.array(z.string().trim().max(32)).max(12).optional().default([]),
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
  screenshots: z
    .array(
      z
        .string()
        .trim()
        .max(950_000)
        .refine(
          (val) =>
            /^https?:\/\//i.test(val) ||
            /^data:image\/(png|webp|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(val),
          { message: "Screenshot must be an https:// URL or an uploaded image data string." }
        )
    )
    .max(8)
    .optional()
    .default([]),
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
  recommended: z.boolean().optional().default(false),
  published: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(1).max(999).optional().default(100),
});

function compactReleasesAndNotes(
  rawReleases: Array<z.infer<typeof releaseSchema>>,
  existingNotes: Record<string, string>,
  slug: string
) {
  const notes: Record<string, string> = { ...existingNotes };
  const manualOnly = rawReleases
    .filter((r) => r.source !== "github")
    .map((r, i) => {
      const ver = r.version.replace(/^v/i, "").trim();
      if (r.changelog && !notes[ver]) {
        notes[ver] = r.changelog.slice(0, 12_000);
      }
      return {
        ...r,
        id: r.id || `${slug}-${r.platform}-${Date.now()}-${i}`,
        version: ver,
        edition: r.edition || "Standard",
        sha256: r.sha256 || null,
        minOsVersion: r.minOsVersion || null,
        isDeprecated: Boolean(r.isDeprecated),
        deprecationReason: r.isDeprecated
          ? (r.deprecationReason || "").trim() || null
          : null,
        changelog: "",
        source: "manual" as const,
        createdAt: r.createdAt || new Date().toISOString(),
      };
    });

  return { manualReleases: manualOnly, releaseNotes: notes };
}

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  if (!sess) {
    setResponseStatus(event, 401);
    return { error: "Sign in with your SSE Account to access Studio." };
  }

  const isAdmin = Boolean(sess.user.isAdmin);
  const method = event.method.toUpperCase();

  if (method === "GET") {
    const [apps, organization] = await Promise.all([
      listApkApps({
        includeUnpublished: true,
        includeRawUrls: true,
        includePrereleasesOverride: true,
        fetchAllReleases: true,
        ownerUserId: isAdmin ? undefined : sess.user.sub,
      }),
      getDeveloperOrgByOwner(sess.user.sub),
    ]);
    const pendingCount = apps.filter((a) => a.approvalStatus === "pending").length;
    return {
      apps,
      organization,
      isAdmin,
      pendingCount,
      mongoConfigured: isMongoConfigured(),
      admin: sess.user.username || sess.user.name,
    };
  }

  if (!isMongoConfigured()) {
    setResponseStatus(event, 503);
    return { error: "MONGODB_URI is required to create, update, or delete apps." };
  }

  if (method === "POST") {
    const body = await readBody(event).catch(() => null);
    const parsed = appBodySchema.safeParse(body);
    if (!parsed.success) {
      setResponseStatus(event, 400);
      return {
        error: "Invalid app payload.",
        details: parsed.error.flatten().fieldErrors,
      };
    }

    const d = parsed.data;
    const slug = slugifyApp(d.slug || d.name);
    if (!slug) {
      setResponseStatus(event, 400);
      return { error: "Valid app name or slug is required." };
    }

    const normalizedSync = normalizeGitHubSyncConfig(d.githubSync);
    const { manualReleases, releaseNotes } = compactReleasesAndNotes(
      d.releases,
      normalizeReleaseNotesMap(d.releaseNotes),
      slug
    );

    const platforms = Array.from(
      new Set([
        ...d.availablePlatforms,
        ...manualReleases.map((r) => r.platform),
      ])
    );

    const { apps } = await getApkCollections();
    const existing = await apps.findOne({ slug });
    if (existing) {
      setResponseStatus(event, 409);
      return { error: `An app with slug "${slug}" already exists.` };
    }

    const org = await getDeveloperOrgByOwner(sess.user.sub);
    if (!isAdmin && !org) {
      setResponseStatus(event, 403);
      return {
        error: "Please set up your Developer Organization in Studio before submitting an app.",
        code: "ORG_REQUIRED",
      };
    }

    const now = new Date();
    const parsedReleaseDate =
      d.releasedAt && !Number.isNaN(Date.parse(d.releasedAt))
        ? new Date(d.releasedAt)
        : now;
    const resolvedReleasedAt = parsedReleaseDate.toISOString().slice(0, 10);
    const resolvedDevName = org
      ? org.name
      : d.developerName?.trim() || "SSE World Labs";
    const resolvedOrgSlug = org ? org.slug : slugifyApp(resolvedDevName);
    const approvalStatus = isAdmin ? "approved" : "pending";

    const doc = {
      slug,
      name: d.name,
      tagline: d.tagline,
      description: d.description,
      whatsNew: d.whatsNew || "",
      packageName: d.packageName?.trim() || null,
      minAndroidVersion: d.minAndroidVersion?.trim() || null,
      developerName: resolvedDevName,
      organizationSlug: resolvedOrgSlug,
      ownerUserId: sess.user.sub,
      ownerUsername: sess.user.username || sess.user.name || null,
      approvalStatus,
      approvalNote: null,
      approvedBy: isAdmin ? sess.user.username || sess.user.name || "SSE Admin" : null,
      approvedAt: isAdmin ? now : null,
      contentRating: d.contentRating?.trim() || "Everyone",
      releasedAt: resolvedReleasedAt,
      tags: normalizeTags(d.tags),
      category: d.category,
      accent: d.accent,
      icon: sanitizeIconUrl(d.icon),
      iconSvg: sanitizeInlineSvg(d.iconSvg),
      websiteUrl: d.websiteUrl || null,
      githubUrl:
        d.githubUrl ||
        (normalizedSync ? `https://github.com/${normalizedSync.repo}` : null),
      screenshots: sanitizeScreenshots(d.screenshots),
      githubSync: normalizedSync,
      releaseNotes,
      deprecatedVersions: normalizeDeprecatedVersions(d.deprecatedVersions || []),
      deprecatedReleaseIds: normalizeDeprecatedReleaseIds(
        d.deprecatedReleaseIds || []
      ),
      deprecationReasons: normalizeDeprecationReasons(d.deprecationReasons || {}),
      releaseDownloadCounts: {},
      availablePlatforms: platforms.length > 0 ? platforms : ["android"],
      releases: manualReleases,
      featured: isAdmin ? d.featured : false,
      recommended: isAdmin ? d.recommended : false,
      published: d.published,
      totalDownloads: 0,
      sortOrder: isAdmin ? d.sortOrder : 100,
      createdBy: sess.user.sub,
      createdAt: parsedReleaseDate,
      updatedAt: now,
    };

    await apps.insertOne(doc);
    if (normalizedSync?.repo) invalidateGitHubRepoCache(normalizedSync.repo);
    setResponseStatus(event, 201);
    return { ok: true, slug, approvalStatus };
  }

  if (method === "PATCH") {
    const body = await readBody(event).catch(() => null);
    const patchSchema = appBodySchema.partial().extend({
      slug: z.string().trim().min(1),
    });
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      setResponseStatus(event, 400);
      return {
        error: "Invalid update payload.",
        details: parsed.error.flatten().fieldErrors,
      };
    }

    const d = parsed.data;
    const slug = slugifyApp(d.slug);
    const { apps } = await getApkCollections();
    const current = await apps.findOne({ slug });
    if (!current) {
      setResponseStatus(event, 404);
      return { error: "App not found." };
    }
    if (!isAdmin && current.ownerUserId !== sess.user.sub) {
      setResponseStatus(event, 403);
      return { error: "You can only edit apps published by your organization." };
    }

    const org = await getDeveloperOrgByOwner(sess.user.sub);
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (!isAdmin && org) {
      updates.developerName = org.name;
      updates.organizationSlug = org.slug;
    }
    if (!isAdmin && current.approvalStatus === "rejected") {
      updates.approvalStatus = "pending";
      updates.approvalNote = null;
    }
    if (d.name !== undefined) updates.name = d.name;
    if (d.tagline !== undefined) updates.tagline = d.tagline;
    if (d.description !== undefined) updates.description = d.description;
    if (d.whatsNew !== undefined) updates.whatsNew = d.whatsNew;
    if (d.packageName !== undefined) updates.packageName = d.packageName?.trim() || null;
    if (d.minAndroidVersion !== undefined) updates.minAndroidVersion = d.minAndroidVersion?.trim() || null;
    if (isAdmin && d.developerName !== undefined) {
      updates.developerName = d.developerName?.trim() || "SSE World Labs";
      updates.organizationSlug = slugifyApp(String(updates.developerName));
    }
    if (d.contentRating !== undefined) updates.contentRating = d.contentRating?.trim() || "Everyone";
    if (d.releasedAt !== undefined) {
      const cleanRel = d.releasedAt?.trim() || "";
      if (cleanRel && !Number.isNaN(Date.parse(cleanRel))) {
        const dt = new Date(cleanRel);
        updates.releasedAt = dt.toISOString().slice(0, 10);
        updates.createdAt = dt;
      } else {
        const fallbackDt = current.createdAt ? new Date(current.createdAt) : new Date();
        updates.releasedAt = fallbackDt.toISOString().slice(0, 10);
      }
    }
    if (d.tags !== undefined) updates.tags = normalizeTags(d.tags);
    if (d.category !== undefined) updates.category = d.category;
    if (d.accent !== undefined) updates.accent = d.accent;
    if (d.icon !== undefined) updates.icon = sanitizeIconUrl(d.icon);
    if (d.iconSvg !== undefined) updates.iconSvg = sanitizeInlineSvg(d.iconSvg);
    if (d.websiteUrl !== undefined) updates.websiteUrl = d.websiteUrl || null;
    if (d.githubUrl !== undefined) updates.githubUrl = d.githubUrl || null;
    if (d.screenshots !== undefined) updates.screenshots = sanitizeScreenshots(d.screenshots);
    if (isAdmin && d.featured !== undefined) updates.featured = d.featured;
    if (isAdmin && d.recommended !== undefined) updates.recommended = d.recommended;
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
      const normalizedSync = normalizeGitHubSyncConfig(d.githubSync);
      updates.githubSync = normalizedSync;
      if (normalizedSync?.repo) {
        invalidateGitHubRepoCache(normalizedSync.repo);
      }
    }

    if (d.releases !== undefined || d.releaseNotes !== undefined) {
      const baseNotes =
        d.releaseNotes !== undefined
          ? normalizeReleaseNotesMap(d.releaseNotes)
          : normalizeReleaseNotesMap(current.releaseNotes);
      if (d.releases !== undefined) {
        const { manualReleases, releaseNotes } = compactReleasesAndNotes(
          d.releases,
          baseNotes,
          slug
        );
        updates.releases = manualReleases;
        updates.releaseNotes = releaseNotes;
        if (d.availablePlatforms !== undefined) {
          updates.availablePlatforms = Array.from(
            new Set([
              ...d.availablePlatforms,
              ...manualReleases.map((r) => r.platform),
            ])
          );
        }
      } else {
        updates.releaseNotes = baseNotes;
      }
    } else if (d.availablePlatforms !== undefined) {
      updates.availablePlatforms = d.availablePlatforms;
    }

    await apps.updateOne({ slug }, { $set: updates });
    return { ok: true, slug };
  }

  if (method === "DELETE") {
    const query = getQuery(event);
    const slug = slugifyApp(String(query.slug || ""));
    if (!slug) {
      setResponseStatus(event, 400);
      return { error: "slug is required." };
    }

    const { apps } = await getApkCollections();
    const current = await apps.findOne({ slug });
    if (!current) {
      setResponseStatus(event, 404);
      return { error: "App not found." };
    }
    if (!isAdmin && current.ownerUserId !== sess.user.sub) {
      setResponseStatus(event, 403);
      return { error: "You can only delete apps published by your organization." };
    }
    await apps.deleteOne({ slug });
    return { ok: true, slug };
  }

  setResponseStatus(event, 405);
  return { error: "Method not allowed." };
});
