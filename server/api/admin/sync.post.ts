import { defineEventHandler, readBody, setHeader, setResponseStatus } from "h3";
import { getSession } from "../../utils/auth";
import { getApkAppBySlug, listApkApps } from "../../utils/apps-store";
import { invalidateGitHubRepoCache } from "../../utils/github-sync";

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  if (!sess || !sess.user.isAdmin) {
    setResponseStatus(event, 403);
    return { error: "Admin access required." };
  }

  const body = (await readBody(event).catch(() => null)) as {
    slug?: string;
  } | null;
  const slug = (body?.slug || "").trim();

  if (slug) {
    const existing = await getApkAppBySlug(slug, {
      includeUnpublished: true,
      skipLiveSync: true,
    });
    if (!existing) {
      setResponseStatus(event, 404);
      return { error: "App not found." };
    }
    if (existing.githubSync?.repo) {
      invalidateGitHubRepoCache(existing.githubSync.repo);
    }
    const refreshed = await getApkAppBySlug(slug, {
      includeUnpublished: true,
      forceRefresh: true,
      fetchAllReleases: true,
    });
    return {
      ok: true,
      slug,
      fileCount: refreshed?.releases.length || 0,
      lastSyncedAt: refreshed?.lastSyncedAt || new Date().toISOString(),
      syncError: refreshed?.syncError || null,
    };
  }

  invalidateGitHubRepoCache(null);
  const all = await listApkApps({
    includeUnpublished: true,
    forceRefresh: true,
    fetchAllReleases: true,
  });
  const syncedApps = all.filter((a) => a.githubSync?.enabled).length;

  return {
    ok: true,
    syncedApps,
    syncedAt: new Date().toISOString(),
  };
});
