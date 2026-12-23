import { NextResponse } from "next/server";
import { getApkAppBySlug } from "@/lib/apps-store";
import { getSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const decodedSlug = decodeURIComponent(slug);
  const { searchParams } = new URL(req.url);
  const prereleasesParam =
    searchParams.get("includePrereleases") ?? searchParams.get("prereleases");
  const includePrereleasesOverride =
    prereleasesParam === "1" || prereleasesParam === "true"
      ? true
      : prereleasesParam === "0" || prereleasesParam === "false"
        ? false
        : true;

  let app = await getApkAppBySlug(decodedSlug, {
    includeUnpublished: false,
    includeRawUrls: false,
    includePrereleasesOverride,
    fetchAllReleases: true,
  });

  if (!app) {
    const sess = await getSession();
    if (sess) {
      const candidate = await getApkAppBySlug(decodedSlug, {
        includeUnpublished: true,
        includeRawUrls: false,
        includePrereleasesOverride,
        fetchAllReleases: true,
      });
      if (
        candidate &&
        (sess.user.isAdmin || candidate.ownerUserId === sess.user.sub)
      ) {
        app = candidate;
      }
    }
  }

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
