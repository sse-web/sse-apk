import {
  defineEventHandler,
  getQuery,
  getRouterParam,
  sendRedirect,
  setHeader,
  setResponseStatus,
} from "h3";
import { getApkAppBySlug } from "../../../utils/apps-store";
import { isSafeFileName } from "../../../utils/update-core";
import { loadUpdateFeed, recordUpdateEvent } from "../../../utils/updates";

export default defineEventHandler(async (event) => {
  const slug = decodeURIComponent(getRouterParam(event, "slug") || "");
  const query = getQuery(event);
  const edition =
    String(query.edition || "full")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 20) || "full";
  const name = String(query.name || "");
  const tag = String(query.tag || "");

  if (!isSafeFileName(name)) {
    setHeader(event, "Cache-Control", "no-store");
    setResponseStatus(event, 400);
    return { ok: false, error: "Not a valid file." };
  }

  const app = await getApkAppBySlug(slug, {
    includeUnpublished: false,
    skipLiveSync: true,
  });
  const repo = app?.githubSync?.enabled === false ? "" : app?.githubSync?.repo;
  if (!app || !repo) {
    setHeader(event, "Cache-Control", "no-store");
    setResponseStatus(event, 404);
    return { ok: false, error: "App not found." };
  }

  const feed = await loadUpdateFeed(repo, edition);
  const url = feed?.filesByTag.get(tag || feed.tag)?.get(name);
  if (!feed || !url) {
    setHeader(event, "Cache-Control", "no-store");
    setResponseStatus(event, 404);
    return { ok: false, error: "That file is not on a current release." };
  }

  const statsPromise = recordUpdateEvent(
    app.slug,
    name.endsWith(".patch") ? "patchDownloads" : "fullDownloads"
  );
  if (typeof event.waitUntil === "function") event.waitUntil(statsPromise);
  else void statsPromise;

  setHeader(event, "Cache-Control", "public, max-age=300");
  return sendRedirect(event, url, 302);
});
