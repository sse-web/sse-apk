import { defineEventHandler, setHeader, setResponseStatus } from "h3";
import { getSession } from "../../utils/auth";
import { listApkApps } from "../../utils/apps-store";
import { getApkCollections, isMongoConfigured } from "../../utils/mongodb";
import { pickBestReleaseForPlatform } from "../../../shared/utils/platforms";
import type { DownloadLogDTO, FileFormat, PlatformId } from "../../../shared/types/apk";

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  if (!sess) {
    setResponseStatus(event, 401);
    return { error: "Sign in required." };
  }

  if (!isMongoConfigured()) {
    return { history: [] };
  }

  const [{ downloadLogs }, allApps] = await Promise.all([
    getApkCollections(),
    listApkApps({ includeUnpublished: false, includeRawUrls: false }),
  ]);

  const appBySlug = new Map(allApps.map((a) => [a.slug, a]));
  const docs = await downloadLogs
    .find({ userId: sess.user.sub })
    .sort({ downloadedAt: -1 })
    .limit(60)
    .toArray();

  const history: DownloadLogDTO[] = docs.map((d) => {
    const slug = String(d.appSlug || "");
    const platform = String(d.platform || "other") as PlatformId;
    const version = String(d.version || "1.0.0");
    const app = appBySlug.get(slug);
    const latest = app ? pickBestReleaseForPlatform(app.releases, platform) : null;

    return {
      id: String(d._id),
      appSlug: slug,
      appName: String(d.appName || app?.name || slug),
      releaseId: String(d.releaseId || ""),
      version,
      platform,
      fileFormat: String(d.fileFormat || "other") as FileFormat,
      fileName: String(d.fileName || "file"),
      downloadedAt: d.downloadedAt
        ? new Date(d.downloadedAt as string | Date).toISOString()
        : new Date().toISOString(),
      latestVersion: latest?.version || null,
      latestReleaseId: latest?.id || null,
      updateAvailable: Boolean(latest && latest.version !== version),
    };
  });

  return { history };
});
