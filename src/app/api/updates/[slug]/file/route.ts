import { after, NextResponse } from "next/server";
import { getApkAppBySlug } from "@/lib/apps-store";
import { isSafeFileName } from "@/lib/update-core";
import { loadUpdateFeed, recordUpdateEvent } from "@/lib/updates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

/**
 * Sends the app to one update file. This does not stream the file through the website: it answers with a redirect to GitHub, which
 * has no time limit and is quick for big files. Only .apk and .patch files that really are on a recent release can be reached.
 * GET /api/updates/<slug>/file?edition=full&tag=v3.2.0&name=FocusFlow-v3.2.0-full-from-3.1.0.patch
 */
export async function GET(req: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug: rawSlug } = await context.params;
  const sp = new URL(req.url).searchParams;
  const edition = (sp.get("edition") || "full").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "full";
  const name = sp.get("name") || "";
  const tag = sp.get("tag") || "";
  const none = { "Cache-Control": "no-store" };

  if (!isSafeFileName(name)) return NextResponse.json({ ok: false, error: "Not a valid file." }, { status: 400, headers: none });
  const app = await getApkAppBySlug(decodeURIComponent(rawSlug), { includeUnpublished: false, skipLiveSync: true });
  const repo = app?.githubSync?.enabled === false ? "" : app?.githubSync?.repo;
  if (!app || !repo) return NextResponse.json({ ok: false, error: "App not found." }, { status: 404, headers: none });

  const feed = await loadUpdateFeed(repo, edition);
  const url = feed?.filesByTag.get(tag || feed.tag)?.get(name);
  if (!feed || !url) return NextResponse.json({ ok: false, error: "That file is not on a current release." }, { status: 404, headers: none });

  after(() => recordUpdateEvent(app.slug, name.endsWith(".patch") ? "patchDownloads" : "fullDownloads"));
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "public, max-age=300" } });
}
