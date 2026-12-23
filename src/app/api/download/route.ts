import { after, NextResponse } from "next/server";
import { getAppBaseUrl, getSession } from "@/lib/auth";
import { getApkAppBySlug, safeReleaseCountKey } from "@/lib/apps-store";
import { getApkCollections, isMongoConfigured } from "@/lib/mongodb";
import { getMimeTypeForFormat, pickBestReleaseForPlatform } from "@/lib/platforms";
import type { PlatformId } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function sanitizeHeaderFilename(name: string): string {
  return (
    name
      .replace(/[\r\n"\\/]+/g, "_")
      .replace(/[^\x20-\x7E]/g, "_")
      .trim() || "download.bin"
  );
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const slug = (searchParams.get("app") || searchParams.get("slug") || "").trim();
  const releaseId = (
    searchParams.get("release") ||
    searchParams.get("id") ||
    ""
  ).trim();
  const requestedOs = (searchParams.get("os") || "").trim().toLowerCase() as PlatformId;
  const requestedEdition = (searchParams.get("edition") || "").trim();

  if (!slug) {
    return NextResponse.json(
      { error: "Missing app parameter." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const sess = await getSession();
  if (!sess) {
    const nextParams = new URLSearchParams();
    if (requestedOs) nextParams.set("os", requestedOs);
    if (releaseId) nextParams.set("release", releaseId);
    if (requestedEdition) nextParams.set("edition", requestedEdition);
    nextParams.set("autoDownload", "1");
    const nextUrl = `/app/${encodeURIComponent(slug)}?${nextParams.toString()}`;
    return NextResponse.redirect(
      new URL(`/sign-in?next=${encodeURIComponent(nextUrl)}`, getAppBaseUrl(req))
    );
  }

  const app = await getApkAppBySlug(slug, {
    includeUnpublished: sess.user.isAdmin,
    includeRawUrls: true,
    includePrereleasesOverride: Boolean(releaseId),
    fetchAllReleases: Boolean(releaseId),
  });
  if (!app) {
    return NextResponse.json(
      { error: "App not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const release = releaseId
    ? app.releases.find((r) => r.id === releaseId) || null
    : requestedOs
      ? pickBestReleaseForPlatform(app.releases, requestedOs, requestedEdition || null)
      : app.releases.find((r) => !r.isDeprecated) || null;

  if (!release || !release.downloadUrl) {
    return NextResponse.json(
      { error: "Requested downloadable build was not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Strictly block downloads for deprecated versions/APKs
  if (release.isDeprecated) {
    return NextResponse.json(
      {
        error: release.deprecationReason
          ? `This version (v${release.version}) is deprecated and cannot be downloaded: ${release.deprecationReason}`
          : `This version (v${release.version}) is deprecated and is no longer available for download. Please download the latest version instead.`,
        deprecated: true,
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const upstreamUrl = release.downloadUrl;
  const upstreamHeaders: Record<string, string> = {
    "User-Agent": "SSE-APK/2.0",
    Accept: "application/octet-stream, */*",
  };
  const rangeHeader = req.headers.get("range");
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
    return NextResponse.json(
      { error: "Could not connect to upstream file storage." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!upstream.ok && upstream.status !== 206) {
    return NextResponse.json(
      {
        error: `Upstream file host returned HTTP ${upstream.status}. Verify the release asset URL.`,
      },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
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

    after(async () => {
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
    });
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

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}
