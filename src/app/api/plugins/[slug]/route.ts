import { NextResponse } from "next/server";
import { getApkAppBySlug } from "@/lib/apps-store";
import { getAppBaseUrl } from "@/lib/auth";
import { loadPluginFeed } from "@/lib/plugins";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/plugins/<slug>            the app's companion plugins (empty for apps without any)
 * GET /api/plugins/<slug>?file=<n>   redirects to one of those files on GitHub
 * Public, like /api/updates, because installed apps are not signed in.
 */
export async function GET(req: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const none = { "Cache-Control": "no-store" };
  const app = await getApkAppBySlug(decodeURIComponent(slug), { includeUnpublished: false, skipLiveSync: true });
  if (!app) return NextResponse.json({ ok: false, error: "App not found." }, { status: 404, headers: none });

  const repo = app.githubSync?.enabled === false ? "" : app.githubSync?.repo;
  const feed = repo ? await loadPluginFeed(repo) : null;

  const file = new URL(req.url).searchParams.get("file");
  if (file !== null) {
    // Only names on the plugin list can be reached, so this can't be used to redirect anywhere else.
    const url = feed?.plugins.some((p) => p.fileName === file) ? feed.files.get(file) : undefined;
    if (!url) return NextResponse.json({ ok: false, error: "That plugin is not on a current release." }, { status: 404, headers: none });
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "public, max-age=300" } });
  }

  const base = `${getAppBaseUrl(req)}/api/plugins/${encodeURIComponent(app.slug)}`;
  return NextResponse.json(
    { ok: true, tag: feed?.tag ?? null, plugins: (feed?.plugins ?? []).map((p) => ({ ...p, url: `${base}?file=${encodeURIComponent(p.fileName)}` })) },
    { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600" } }
  );
}
