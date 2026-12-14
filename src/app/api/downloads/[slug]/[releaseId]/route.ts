import { after, NextResponse } from "next/server";
import { getAppBaseUrl, getSession } from "@/lib/auth";
import { getApkAppBySlug } from "@/lib/apps-store";
import { getApkCollections, isMongoConfigured } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "private, no-store" };

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string; releaseId: string }> }
) {
  const { slug: rawSlug, releaseId: rawReleaseId } = await context.params;
  const slug = decodeURIComponent(rawSlug).trim();
  const releaseId = decodeURIComponent(rawReleaseId).trim();
  const { searchParams } = new URL(req.url);
  const redirectMode = searchParams.get("redirect") === "1";

  const sess = await getSession();
  if (!sess) {
    if (redirectMode) {
      const nextUrl = `/app/${encodeURIComponent(slug)}`;
      return NextResponse.redirect(
        new URL(
          `/sign-in?next=${encodeURIComponent(nextUrl)}`,
          getAppBaseUrl(req)
        )
      );
    }
    return NextResponse.json(
      {
        error: "Sign in with SSE Accounts before downloading files.",
        requiresLogin: true,
      },
      { status: 401, headers: NO_CACHE }
    );
  }

  const app = await getApkAppBySlug(slug, {
    includeUnpublished: sess.user.isAdmin,
    includeRawUrls: true,
  });
  if (!app) {
    return NextResponse.json(
      { error: "App not found." },
      { status: 404, headers: NO_CACHE }
    );
  }

  const release = app.releases.find((r) => r.id === releaseId);
  if (!release || !release.downloadUrl) {
    return NextResponse.json(
      { error: "Downloadable file not found for this build." },
      { status: 404, headers: NO_CACHE }
    );
  }

  const downloadUrl = release.downloadUrl;

  // Record telemetry & personal download history in background without delaying the download
  if (isMongoConfigured()) {
    const userId = sess.user.sub;
    const userName = sess.user.name;
    const userEmail = sess.user.email;
    const appSlug = app.slug;
    const appName = app.name;

    after(async () => {
      try {
        const { apps, downloadLogs } = await getApkCollections();
        await Promise.all([
          apps.updateOne(
            { slug: appSlug, "releases.id": release.id },
            {
              $inc: {
                totalDownloads: 1,
                "releases.$.downloadCount": 1,
              },
            }
          ),
          downloadLogs.insertOne({
            userId,
            userName,
            userEmail,
            appSlug,
            appName,
            releaseId: release.id,
            version: release.version,
            platform: release.platform,
            fileFormat: release.fileFormat,
            fileName: release.fileName,
            downloadedAt: new Date(),
          }),
        ]);
      } catch {
        /* non-fatal logging */
      }
    });
  }

  if (redirectMode) {
    return NextResponse.redirect(downloadUrl);
  }

  return NextResponse.json(
    {
      ok: true,
      downloadUrl,
      fileName: release.fileName,
      version: release.version,
      platform: release.platform,
      fileFormat: release.fileFormat,
      sha256: release.sha256,
    },
    { status: 200, headers: NO_CACHE }
  );
}
