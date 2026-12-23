import { after, NextResponse } from "next/server";
import { getApkAppBySlug } from "@/lib/apps-store";
import { getAppBaseUrl } from "@/lib/auth";
import { buildUpdateAnswer } from "@/lib/update-core";
import { loadUpdateFeed, recordUpdateEvent } from "@/lib/updates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * What installed apps ask: "is there a newer version, and what is the smallest way to get it?"
 * GET /api/updates/<slug>?edition=full&version=3.1.0&code=56
 * Public, because the app may not be signed in. It returns the newest version, the full APK, and patches from recent versions.
 */
export async function GET(req: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug: rawSlug } = await context.params;
  const slug = decodeURIComponent(rawSlug);
  const sp = new URL(req.url).searchParams;
  const edition = (sp.get("edition") || "full").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) || "full";
  const version = (sp.get("version") || "").slice(0, 40);
  const code = Number(sp.get("code"));
  const headers = { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" };

  const app = await getApkAppBySlug(slug, { includeUnpublished: false, skipLiveSync: true });
  if (!app) return NextResponse.json({ ok: false, error: "App not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });

  const repo = app.githubSync?.enabled === false ? "" : app.githubSync?.repo;
  if (!repo) return NextResponse.json({ ok: true, supported: false, updateAvailable: false, latest: null }, { headers });

  const feed = await loadUpdateFeed(repo, edition, { forceRefresh: sp.get("refresh") === "1" });
  after(() => recordUpdateEvent(app.slug, "checks"));
  if (!feed) return NextResponse.json({ ok: true, supported: true, updateAvailable: false, latest: null }, { headers });

  const base = getAppBaseUrl(req);
  const files = feed.filesByTag.get(feed.tag);
  const answer = buildUpdateAnswer(feed.manifest, { version, code }, (name) =>
    files?.has(name)
      ? `${base}/api/updates/${encodeURIComponent(app.slug)}/file?edition=${edition}&tag=${encodeURIComponent(feed.tag)}&name=${encodeURIComponent(name)}`
      : null
  );
  return NextResponse.json({ ...answer, supported: true, tag: feed.tag }, { headers });
}
