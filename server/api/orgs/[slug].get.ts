import {
  defineEventHandler,
  getRouterParam,
  setHeader,
  setResponseStatus,
} from "h3";
import { listApkApps, slugifyApp } from "../../utils/apps-store";
import { getDeveloperOrgBySlug } from "../../utils/orgs-store";
import type { DeveloperOrgDTO } from "../../../shared/types/apk";

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const rawSlug = decodeURIComponent(getRouterParam(event, "slug") || "");
  const cleanSlug = slugifyApp(rawSlug);
  if (!cleanSlug) {
    setResponseStatus(event, 400);
    return { error: "Invalid organization slug." };
  }

  const [storedOrg, allApprovedApps] = await Promise.all([
    getDeveloperOrgBySlug(cleanSlug),
    listApkApps({
      includeUnpublished: false,
      includeRawUrls: false,
    }),
  ]);

  const orgApps = allApprovedApps.filter((app) => {
    const appOrgSlug = app.organizationSlug || slugifyApp(app.developerName);
    return appOrgSlug === cleanSlug;
  });

  if (!storedOrg && orgApps.length === 0) {
    setResponseStatus(event, 404);
    return { error: "Developer organization not found." };
  }

  const organization: DeveloperOrgDTO = storedOrg || {
    id: cleanSlug,
    slug: cleanSlug,
    name: orgApps[0]?.developerName || rawSlug,
    description: `Official publisher on SSE Store with ${orgApps.length} verified app${orgApps.length === 1 ? "" : "s"}.`,
    websiteUrl: orgApps[0]?.websiteUrl || null,
    githubUrl: null,
    logo: orgApps[0]?.icon || null,
    ownerUserId: orgApps[0]?.ownerUserId || "",
    ownerUsername: orgApps[0]?.ownerUsername || null,
    verified: cleanSlug.startsWith("sse"),
    createdAt: orgApps[0]?.createdAt || new Date().toISOString(),
    updatedAt: orgApps[0]?.updatedAt || new Date().toISOString(),
  };

  const totalDownloads = orgApps.reduce((s, a) => s + (a.totalDownloads || 0), 0);

  return {
    organization,
    apps: orgApps,
    stats: {
      totalApps: orgApps.length,
      totalDownloads,
    },
  };
});
