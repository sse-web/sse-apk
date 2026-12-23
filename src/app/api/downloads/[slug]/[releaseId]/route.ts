import { NextResponse } from "next/server";
import { getAppBaseUrl } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string; releaseId: string }> }
) {
  const { slug, releaseId } = await context.params;
  const target = new URL("/api/download", getAppBaseUrl(req));
  target.searchParams.set("app", decodeURIComponent(slug));
  target.searchParams.set("release", decodeURIComponent(releaseId));
  return NextResponse.redirect(target.toString(), 307);
}
