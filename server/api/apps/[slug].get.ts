import { defineEventHandler, getQuery, getRouterParam, setHeader, setResponseStatus } from "h3";
import { getApkAppBySlug } from "../../utils/apps-store";
import { getSession } from "../../utils/auth";

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const slug = decodeURIComponent(getRouterParam(event, "slug") || "");
  const query = getQuery(event);
  const sess = getSession(event);
  const prereleasesParam =
    query.includePrereleases !== undefined
      ? String(query.includePrereleases)
      : query.prereleases !== undefined
        ? String(query.prereleases)
        : null;

  const includePrereleasesOverride =
    prereleasesParam === "1" || prereleasesParam === "true"
      ? true
      : prereleasesParam === "0" || prereleasesParam === "false"
        ? false
        : true;

  const app = await getApkAppBySlug(slug, {
    includeUnpublished: true,
    includeRawUrls: false,
    includePrereleasesOverride,
    fetchAllReleases: true,
  });

  if (!app) {
    setResponseStatus(event, 404);
    return { error: "App not found." };
  }

  const isPublic = app.published && app.approvalStatus === "approved";
  const canPreview = Boolean(
    sess && (sess.user.isAdmin || (app.ownerUserId && app.ownerUserId === sess.user.sub))
  );

  if (!isPublic && !canPreview) {
    setResponseStatus(event, 404);
    return { error: "App not found." };
  }

  return { app };
});
