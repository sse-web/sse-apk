import { defineEventHandler, getQuery, getRouterParam, setHeader, setResponseStatus } from "h3";
import { getApkAppBySlug } from "../../../utils/apps-store";
import { getAppBaseUrl } from "../../../utils/auth";
import { buildUpdateAnswer } from "../../../utils/update-core";
import { loadUpdateFeed, recordUpdateEvent } from "../../../utils/updates";

export default defineEventHandler(async (event) => {
  const slug = decodeURIComponent(getRouterParam(event, "slug") || "");
  const query = getQuery(event);
  const edition =
    String(query.edition || "full")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 20) || "full";
  const version = String(query.version || "").slice(0, 40);
  const code = Number(query.code);

  const app = await getApkAppBySlug(slug, {
    includeUnpublished: false,
    skipLiveSync: true,
  });
  if (!app) {
    setHeader(event, "Cache-Control", "no-store");
    setResponseStatus(event, 404);
    return { ok: false, error: "App not found." };
  }

  setHeader(event, "Cache-Control", "public, s-maxage=120, stale-while-revalidate=600");
  const repo = app.githubSync?.enabled === false ? "" : app.githubSync?.repo;
  if (!repo) {
    return { ok: true, supported: false, updateAvailable: false, latest: null };
  }

  const feed = await loadUpdateFeed(repo, edition, {
    forceRefresh: query.refresh === "1",
  });
  const statsPromise = recordUpdateEvent(app.slug, "checks");
  if (typeof event.waitUntil === "function") event.waitUntil(statsPromise);
  else void statsPromise;

  if (!feed) {
    return { ok: true, supported: true, updateAvailable: false, latest: null };
  }

  const base = getAppBaseUrl(event);
  const files = feed.filesByTag.get(feed.tag);
  const answer = buildUpdateAnswer(feed.manifest, { version, code }, (name) =>
    files?.has(name)
      ? `${base}/api/updates/${encodeURIComponent(app.slug)}/file?edition=${edition}&tag=${encodeURIComponent(feed.tag)}&name=${encodeURIComponent(name)}`
      : null
  );
  return { ...answer, supported: true, tag: feed.tag };
});
