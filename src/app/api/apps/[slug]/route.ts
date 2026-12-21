import { NextResponse } from "next/server";
import { getApkAppBySlug } from "@/lib/apps-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(req.url);
  const prereleasesParam =
    searchParams.get("includePrereleases") ?? searchParams.get("prereleases");
  const includePrereleasesOverride =
    prereleasesParam === "1" || prereleasesParam === "true"
      ? true
      : prereleasesParam === "0" || prereleasesParam === "false"
        ? false
        : true; // Always include pre-releases on app detail page so users can toggle & inspect them

  const app = await getApkAppBySlug(decodeURIComponent(slug), {
    includeUnpublished: false,
    includeRawUrls: false,
    includePrereleasesOverride,
    fetchAllReleases: true,
  });
  if (!app) {
    return NextResponse.json(
      { error: "App not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }
  return NextResponse.json(
    { app },
    { headers: { "Cache-Control": "no-store" } }
  );
}
