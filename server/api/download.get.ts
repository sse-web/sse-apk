import {
  defineEventHandler,
  getQuery,
  getRequestHeader,
  sendRedirect,
  setHeader,
  setResponseStatus,
} from "h3";
import { getAppBaseUrl, getSession } from "../utils/auth";
import { getApkAppBySlug, safeReleaseCountKey } from "../utils/apps-store";
import { getApkCollections, isMongoConfigured } from "../utils/mongodb";
import { getMimeTypeForFormat, pickBestReleaseForPlatform } from "../../shared/utils/platforms";
import type { PlatformId } from "../../shared/types/apk";

function sanitizeHeaderFilename(name: string): string {
  return (
    name
      .replace(/[\r\n"\\/]+/g, "_")
      .replace(/[^\x20-\x7E]/g, "_")
      .trim() || "download.bin"
  );
}

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const query = getQuery(event);
  const slug = String(query.app || query.slug || "").trim();
  const releaseId = String(query.release || query.id || "").trim();
  const requestedOs = String(query.os || "").trim().toLowerCase() as PlatformId;
  const requestedEdition = String(query.edition || "").trim();

  if (!slug) {
    setResponseStatus(event, 400);
    return { error: "Missing app parameter." };
  }

  const sess = getSession(event);
  if (!sess) {
    const nextParams = new URLSearchParams();
    if (requestedOs) nextParams.set("os", requestedOs);
    if (releaseId) nextParams.set("release", releaseId);
    if (requestedEdition) nextParams.set("edition", requestedEdition);
    nextParams.set("autoDownload", "1");
    const nextUrl = `/app/${encodeURIComponent(slug)}?${nextParams.toString()}`;
    return sendRedirect(
      event,
      `${getAppBaseUrl(event)}/sign-in?next=${encodeURIComponent(nextUrl)}`
    );
  }

  const app = await getApkAppBySlug(slug, {
    includeUnpublished: sess.user.isAdmin,
    includeRawUrls: true,
    includePrereleasesOverride: Boolean(releaseId),
    fetchAllReleases: Boolean(releaseId),
  });
  if (!app) {
    setResponseStatus(event, 404);
    return { error: "App not found." };
  }

  const release = releaseId
    ? app.releases.find((r) => r.id === releaseId) || null
    : requestedOs
      ? pickBestReleaseForPlatform(app.releases, requestedOs, requestedEdition || null)
      : app.releases.find((r) => !r.isDeprecated) || null;

  if (!release || !release.downloadUrl) {
    setResponseStatus(event, 404);
    return { error: "Requested downloadable build was not found." };
  }

  // Strictly block downloads for deprecated versions/APKs
  if (release.isDeprecated) {
    setResponseStatus(event, 403);
    return {
      error: release.deprecationReason
        ? `This version (v${release.version}) is deprecated and cannot be downloaded: ${release.deprecationReason}`
        : `This version (v${release.version}) is deprecated and is no longer available for download. Please download the latest version instead.`,
      deprecated: true,
    };
  }

  const upstreamUrl = release.downloadUrl;
  const upstreamHeaders: Record<string, string> = {
    "User-Agent": "SSE-APK/2.3",
    Accept: "application/octet-stream, */*",
  };
  const rangeHeader = getRequestHeader(event, "range");
  if (rangeHeader) {
    upstreamHeaders.Range = rangeHeader;
  }
  const ghToken = (process.env.GITHUB_API_TOKEN || "").trim();
  if (
    ghToken &&
    /^https?:\/\/(api\.|www\.)?github\.com\//i.test(upstreamUrl)
  ) {
    upstreamHeaders.Authorization = `Bearer ${ghToken}`;
  }

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: "GET",
      headers: upstreamHeaders,
      redirect: "follow",
      cache: "no-store",
    });
  } catch {
    setResponseStatus(event, 502);
    return { error: "Could not connect to upstream file storage." };
  }

  if (!upstream.ok && upstream.status !== 206) {
    setResponseStatus(event, 502);
    return {
      error: `Upstream file host returned HTTP ${upstream.status}. Verify the release asset URL.`,
    };
  }

  const isInitialByteRequest = !rangeHeader || /^bytes=0-/i.test(rangeHeader);
  if (isInitialByteRequest && isMongoConfigured()) {
    const userId = sess.user.sub;
    const userName = sess.user.name;
    const userEmail = sess.user.email;
    const appSlug = app.slug;
    const appName = app.name;
    const relCopy = { ...release };
    const safeKey = safeReleaseCountKey(relCopy.id);

    const logPromise = (async () => {
      try {
        const { apps, downloadLogs } = await getApkCollections();
        await Promise.all([
          apps.updateOne(
            { slug: appSlug },
            {
              $inc: {
                totalDownloads: 1,
                [`releaseDownloadCounts.${safeKey}`]: 1,
              },
            }
          ),
          apps.updateOne(
            { slug: appSlug, "releases.id": relCopy.id },
            { $inc: { "releases.$.downloadCount": 1 } }
          ),
          downloadLogs.insertOne({
            userId,
            userName,
            userEmail,
            appSlug,
            appName,
            releaseId: relCopy.id,
            version: relCopy.version,
            platform: relCopy.platform,
            fileFormat: relCopy.fileFormat,
            edition: relCopy.edition,
            fileName: relCopy.fileName,
            downloadedAt: new Date(),
          }),
        ]);
      } catch {
        /* non-fatal logging */
      }
    })();

    if (typeof event.waitUntil === "function") {
      event.waitUntil(logPromise);
    } else {
      void logPromise;
    }
  }

  const safeAscii = sanitizeHeaderFilename(release.fileName);
  const encodedUtf8 = encodeURIComponent(release.fileName);
  const outHeaders = new Headers();
  outHeaders.set("Cache-Control", "private, no-store");
  outHeaders.set("X-Content-Type-Options", "nosniff");
  outHeaders.set(
    "Content-Disposition",
    `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodedUtf8}`
  );

  const upstreamType = upstream.headers.get("content-type") || "";
  const resolvedContentType =
    upstreamType && !upstreamType.includes("text/html")
      ? upstreamType
      : getMimeTypeForFormat(release.fileFormat);
  outHeaders.set("Content-Type", resolvedContentType);

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) outHeaders.set("Content-Length", contentLength);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) outHeaders.set("Content-Range", contentRange);
  const acceptRanges = upstream.headers.get("accept-ranges");
  if (acceptRanges) outHeaders.set("Accept-Ranges", acceptRanges);
  else outHeaders.set("Accept-Ranges", "bytes");

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
});
