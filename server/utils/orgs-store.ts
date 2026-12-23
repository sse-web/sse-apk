import type { Document } from "mongodb";
import type { ApkUser, DeveloperOrgDTO } from "../../shared/types/apk";
import { sanitizeIconUrl, slugifyApp } from "./apps-store";
import { getApkCollections, isMongoConfigured } from "./mongodb";

export function serializeDeveloperOrg(doc: Document): DeveloperOrgDTO {
  return {
    id: String(doc._id || doc.slug || ""),
    slug: String(doc.slug || ""),
    name: String(doc.name || "SSE Developer"),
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

export async function getDeveloperOrgByOwner(
  ownerUserId: string
): Promise<DeveloperOrgDTO | null> {
  if (!ownerUserId || !isMongoConfigured()) return null;
  const { developerOrgs } = await getApkCollections();
  const doc = await developerOrgs.findOne({ ownerUserId });
  return doc ? serializeDeveloperOrg(doc) : null;
}

export async function getDeveloperOrgBySlug(
  slug: string
): Promise<DeveloperOrgDTO | null> {
  const clean = slugifyApp(slug);
  if (!clean || !isMongoConfigured()) return null;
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
    await developerOrgs.updateOne(
      { ownerUserId: user.sub },
      { $set: payload }
    );
    // Keep developerName and organizationSlug synchronized across all apps owned by this user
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
