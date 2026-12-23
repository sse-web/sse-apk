import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getApkAppBySlug, listApkApps } from "@/lib/apps-store";
import { invalidateGitHubRepoCache } from "@/lib/github-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: NO_CACHE }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    slug?: string;
  } | null;
  const slug = (body?.slug || "").trim();

  if (slug) {
    const existing = await getApkAppBySlug(slug, {
      includeUnpublished: true,
      skipLiveSync: true,
    });
    if (!existing) {
      return NextResponse.json(
        { error: "App not found." },
        { status: 404, headers: NO_CACHE }
      );
    }
    if (!sess.user.isAdmin && existing.ownerUserId !== sess.user.sub) {
      return NextResponse.json(
        { error: "You do not have permission to sync this app." },
        { status: 403, headers: NO_CACHE }
      );
    }
    if (existing.githubSync?.repo) {
      invalidateGitHubRepoCache(existing.githubSync.repo);
    }
    const refreshed = await getApkAppBySlug(slug, {
      includeUnpublished: true,
      forceRefresh: true,
    });
    return NextResponse.json(
      {
        ok: true,
        slug,
        fileCount: refreshed?.releases.length || 0,
        lastSyncedAt: refreshed?.lastSyncedAt || new Date().toISOString(),
        syncError: refreshed?.syncError || null,
      },
      { headers: NO_CACHE }
    );
  }

  if (!sess.user.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required to sync all apps." },
      { status: 403, headers: NO_CACHE }
    );
  }

  invalidateGitHubRepoCache(null);
  const all = await listApkApps({
    includeUnpublished: true,
    forceRefresh: true,
  });
  const syncedApps = all.filter((a) => a.githubSync?.enabled).length;

  return NextResponse.json(
    {
      ok: true,
      syncedApps,
      syncedAt: new Date().toISOString(),
    },
    { headers: NO_CACHE }
  );
}
