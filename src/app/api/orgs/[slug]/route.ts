import { NextResponse } from "next/server";
import { listApkApps, slugifyApp } from "@/lib/apps-store";
import {
  DEFAULT_ORG_NAME,
  DEFAULT_ORG_SLUG,
  getDeveloperOrgBySlug,
} from "@/lib/orgs-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cleanSlug = slugifyApp(decodeURIComponent(slug));
  if (!cleanSlug) {
    return NextResponse.json(
      { error: "Invalid organization slug." },
      { status: 400, headers: NO_CACHE }
    );
  }

  let org = await getDeveloperOrgBySlug(cleanSlug);
  const apps = await listApkApps({
    includeUnpublished: false,
    includeRawUrls: false,
    organizationSlug: cleanSlug,
  });

  if (!org && cleanSlug === DEFAULT_ORG_SLUG) {
    org = {
      id: DEFAULT_ORG_SLUG,
      slug: DEFAULT_ORG_SLUG,
      name: DEFAULT_ORG_NAME,
      description:
        "Official publisher organization for verified SSE ecosystem applications across Android, Windows, macOS, and Linux.",
      websiteUrl: "https://sse-stores.vercel.app",
      githubUrl: "https://github.com/sse-web",
      logo: null,
      ownerUserId: "sse-system-admin",
      ownerUsername: "sse-admin",
      verified: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  if (!org && apps.length > 0) {
    org = {
      id: cleanSlug,
      slug: cleanSlug,
      name: apps[0].developerName || cleanSlug,
      description: "",
      websiteUrl: apps[0].websiteUrl || null,
      githubUrl: apps[0].githubUrl || null,
      logo: null,
      ownerUserId: apps[0].ownerUserId || "",
      ownerUsername: apps[0].ownerUsername || null,
      verified: false,
      createdAt: apps[0].createdAt,
      updatedAt: apps[0].updatedAt,
    };
  }

  if (!org) {
    return NextResponse.json(
      { error: "Developer organization not found." },
      { status: 404, headers: NO_CACHE }
    );
  }

  const totalDownloads = apps.reduce(
    (sum, a) => sum + Number(a.totalDownloads || 0),
    0
  );

  return NextResponse.json(
    {
      organization: org,
      apps,
      stats: {
        appCount: apps.length,
        totalDownloads,
      },
    },
    { headers: NO_CACHE }
  );
}
