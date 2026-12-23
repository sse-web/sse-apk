import type { Document } from "mongodb";
import type { ApkUser, DeveloperOrgDTO } from "@/lib/types";
import { sanitizeIconUrl, slugifyApp } from "@/lib/apps-store";
import { getApkCollections, isMongoConfigured } from "@/lib/mongodb";

export const DEFAULT_ORG_NAME = "SSE Developers Labs";
export const DEFAULT_ORG_SLUG = "sse-developers-labs";

declare global {
  // eslint-disable-next-line no-var
  var _sseDefaultOrgMigrated: boolean | undefined;
}

export function serializeDeveloperOrg(doc: Document): DeveloperOrgDTO {
  return {
    id: String(doc._id || doc.slug || ""),
    slug: String(doc.slug || ""),
    name: String(doc.name || DEFAULT_ORG_NAME),
    description: String(doc.description || ""),
    websiteUrl:
      typeof doc.websiteUrl === "string" && doc.websiteUrl.trim()
        ? doc.websiteUrl.trim()
        : null,
    githubUrl:
      typeof doc.githubUrl === "string" && doc.githubUrl.trim()
        ? doc.githubUrl.trim()
        : null,
    logo: sanitizeIconUrl(doc.logo),
    ownerUserId: String(doc.ownerUserId || ""),
    ownerUsername:
      typeof doc.ownerUsername === "string" && doc.ownerUsername.trim()
        ? doc.ownerUsername.trim()
        : null,
    verified: Boolean(doc.verified),
    createdAt: doc.createdAt
      ? new Date(doc.createdAt as string | Date).toISOString()
      : new Date().toISOString(),
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt as string | Date).toISOString()
      : new Date().toISOString(),
  };
}

/**
 * Ensures the official "SSE Developers Labs" organization exists and links all
 * legacy/previous apps (missing organizationSlug or using legacy SSE World Labs / SSE Developers)
 * directly to /org/sse-developers-labs.
 */
export async function ensureDefaultOrgAndMigrateApps(): Promise<void> {
  if (globalThis._sseDefaultOrgMigrated || !isMongoConfigured()) return;
  try {
    const { developerOrgs, apps } = await getApkCollections();
    const now = new Date();
    await developerOrgs.updateOne(
      { slug: DEFAULT_ORG_SLUG },
      {
        $setOnInsert: {
          slug: DEFAULT_ORG_SLUG,
          name: DEFAULT_ORG_NAME,
          description:
            "Official publisher organization for verified SSE ecosystem applications across Android, Windows, macOS, and Linux.",
          websiteUrl: "https://sse-stores.vercel.app",
          githubUrl: "https://github.com/sse-web",
          logo: null,
          ownerUserId: "sse-system-admin",
          ownerUsername: "sse-admin",
          verified: true,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true }
    );

    // Connect all previous/legacy apps to SSE Developers Labs (/org/sse-developers-labs)
    await apps.updateMany(
      {
        $or: [
          { organizationSlug: { $exists: false } },
          { organizationSlug: null },
          { organizationSlug: "" },
          { organizationSlug: { $in: ["sse-world-labs", "sse-developers"] } },
          { developerName: { $in: ["SSE World Labs", "SSE Developers", "", null] } },
        ],
      },
      {
        $set: {
          developerName: DEFAULT_ORG_NAME,
          organizationSlug: DEFAULT_ORG_SLUG,
        },
      }
    );

    globalThis._sseDefaultOrgMigrated = true;
  } catch {
    /* non-fatal */
  }
}

export async function getDeveloperOrgByOwner(
  ownerUserId: string
): Promise<DeveloperOrgDTO | null> {
  if (!ownerUserId || !isMongoConfigured()) return null;
  await ensureDefaultOrgAndMigrateApps();
  const { developerOrgs } = await getApkCollections();
  const doc = await developerOrgs.findOne({ ownerUserId });
  return doc ? serializeDeveloperOrg(doc) : null;
}

export async function getDeveloperOrgBySlug(
  slug: string
): Promise<DeveloperOrgDTO | null> {
  const clean = slugifyApp(slug);
  if (!clean || !isMongoConfigured()) return null;
  await ensureDefaultOrgAndMigrateApps();
  const { developerOrgs } = await getApkCollections();
  const doc = await developerOrgs.findOne({ slug: clean });
  return doc ? serializeDeveloperOrg(doc) : null;
}

export async function upsertDeveloperOrg(
  user: ApkUser,
  input: {
    name: string;
    slug?: string;
    description?: string;
    websiteUrl?: string;
    githubUrl?: string;
    logo?: string;
  }
): Promise<DeveloperOrgDTO> {
  await ensureDefaultOrgAndMigrateApps();
  const { developerOrgs, apps } = await getApkCollections();
  const existing = await developerOrgs.findOne({ ownerUserId: user.sub });
  const now = new Date();

  const cleanName = input.name.trim().slice(0, 80);
  const desiredSlug = slugifyApp(input.slug || cleanName);
  if (!desiredSlug) {
    throw new Error("Please enter a valid organization name.");
  }

  let finalSlug = existing ? String(existing.slug) : desiredSlug;
  if (!existing || (input.slug && desiredSlug !== existing.slug)) {
    const conflict = await developerOrgs.findOne({
      slug: desiredSlug,
      ownerUserId: { $ne: user.sub },
    });
    if (conflict) {
      throw new Error(`Organization handle "${desiredSlug}" is already taken.`);
    }
    finalSlug = desiredSlug;
  }

  const payload = {
    slug: finalSlug,
    name: cleanName,
    description: (input.description || "").trim().slice(0, 600),
    websiteUrl: (input.websiteUrl || "").trim() || null,
    githubUrl: (input.githubUrl || "").trim() || null,
    logo: sanitizeIconUrl(input.logo),
    ownerUserId: user.sub,
    ownerUsername: user.username || user.name || null,
    verified: Boolean(existing?.verified || user.isAdmin),
    updatedAt: now,
  };

  if (existing) {
    await developerOrgs.updateOne({ ownerUserId: user.sub }, { $set: payload });
    await apps.updateMany(
      { ownerUserId: user.sub },
      {
        $set: {
          developerName: cleanName,
          organizationSlug: finalSlug,
          updatedAt: now,
        },
      }
    );
  } else {
    await developerOrgs.insertOne({
      ...payload,
      createdAt: now,
    });
  }

  const saved = await developerOrgs.findOne({ ownerUserId: user.sub });
  return serializeDeveloperOrg(saved!);
}
