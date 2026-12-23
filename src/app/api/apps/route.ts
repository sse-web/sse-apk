import { NextResponse } from "next/server";
import { listApkApps } from "@/lib/apps-store";
import type { FileFormat, PlatformId } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const platformsParam = (searchParams.get("platforms") || "").trim();
  const matchMode = searchParams.get("match") === "all" ? "all" : "any";
  const formatParam = (searchParams.get("format") || "").trim().toLowerCase();
  const category = (searchParams.get("category") || "").trim().toLowerCase();
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  // Never include raw download URLs in public listing — downloads go through login-gated /api/downloads/[slug]/[releaseId]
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

  return NextResponse.json(
    {
      apps: filtered,
      totalApps: allApps.length,
      totalBuilds,
      totalDownloads,
      categories,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
