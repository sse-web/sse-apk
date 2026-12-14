import { NextResponse } from "next/server";
import { getApkAppBySlug } from "@/lib/apps-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const app = await getApkAppBySlug(decodeURIComponent(slug), {
    includeUnpublished: false,
    includeRawUrls: false,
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
