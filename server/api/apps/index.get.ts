import { defineEventHandler, getQuery, setHeader } from "h3";
import { listApkApps } from "../../utils/apps-store";
import type { FileFormat, PlatformId } from "../../../shared/types/apk";

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const query = getQuery(event);
  const platformsParam = String(query.platforms || "").trim();
  const matchMode = query.match === "all" ? "all" : "any";
  const formatParam = String(query.format || "").trim().toLowerCase();
  const category = String(query.category || "").trim().toLowerCase();
  const q = String(query.q || "").trim().toLowerCase();

  const allApps = await listApkApps({
    includeUnpublished: false,
    includeRawUrls: false,
  });

  const selectedPlatforms = platformsParam
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean) as PlatformId[];

  const filtered = allApps.filter((app) => {
    if (selectedPlatforms.length > 0) {
      const has =
        matchMode === "all"
          ? selectedPlatforms.every((p) => app.availablePlatforms.includes(p))
          : selectedPlatforms.some((p) => app.availablePlatforms.includes(p));
      if (!has) return false;
    }
    if (formatParam && formatParam !== "all") {
      if (!app.releases.some((r) => r.fileFormat === (formatParam as FileFormat))) {
        return false;
      }
    }
    if (category && category !== "all") {
      if (app.category.toLowerCase() !== category) return false;
    }
    if (q) {
      const hay = [
        app.name,
        app.slug,
        app.tagline,
        app.description,
        app.category,
        ...app.availablePlatforms,
        ...app.releases.map((r) => `${r.fileFormat} ${r.fileName} ${r.version}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const categories = Array.from(
    new Set(allApps.map((a) => a.category).filter(Boolean))
  ).sort();

  const totalDownloads = allApps.reduce((s, a) => s + a.totalDownloads, 0);
  const totalBuilds = allApps.reduce((s, a) => s + a.releases.length, 0);

  return {
    apps: filtered,
    totalApps: allApps.length,
    totalBuilds,
    totalDownloads,
    categories,
  };
});
