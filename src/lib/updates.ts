import { fetchRawGitHubReleases, normalizeGitHubRepoSlug } from "@/lib/github-sync";
import { getApkCollections, isMongoConfigured } from "@/lib/mongodb";
import { manifestEdition, parseManifest, type UpdateManifest } from "@/lib/update-core";

/** The newest release of an app that has an update manifest for one edition, and where its files are. */
export interface UpdateFeed {
  repo: string;
  tag: string;
  manifest: UpdateManifest;
  /** file name -> GitHub download address, for each release that was looked at, newest first */
  filesByTag: Map<string, Map<string, string>>;
}

const FEED_TTL_MS = 3 * 60 * 1000;
const feeds = (globalThis as unknown as { _sseUpdateFeeds?: Map<string, { at: number; feed: UpdateFeed | null }> });
function feedCache() {
  if (!feeds._sseUpdateFeeds) feeds._sseUpdateFeeds = new Map();
  return feeds._sseUpdateFeeds;
}

/** Called when GitHub tells us a release changed (see /api/webhooks/github). */
export function invalidateUpdateCache(repo?: string | null): void {
  const c = feedCache();
  if (!repo) { c.clear(); return; }
  const norm = normalizeGitHubRepoSlug(repo).toLowerCase();
  for (const k of Array.from(c.keys())) if (k.startsWith(norm + "|")) c.delete(k);
}

async function fetchManifest(url: string): Promise<UpdateManifest | null> {
  try {
    const r = await fetch(url, { cache: "no-store", headers: { "User-Agent": "sse-apk-updates" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const text = await r.text();
    if (text.length > 200_000) return null;
    return parseManifest(JSON.parse(text));
  } catch {
    return null;
  }
}

/**
 * Looks through the latest releases for the newest one with a valid manifest for this edition. Prereleases and drafts are skipped.
 * Results are kept for a few minutes. Release files must be public, because the app downloads them from GitHub.
 */
export async function loadUpdateFeed(repoInput: string, edition: string, opts?: { forceRefresh?: boolean }): Promise<UpdateFeed | null> {
  const repo = normalizeGitHubRepoSlug(repoInput);
  if (!repo) return null;
  const key = `${repo.toLowerCase()}|${edition}`;
  const cache = feedCache();
  const hit = cache.get(key);
  if (!opts?.forceRefresh && hit && Date.now() - hit.at < FEED_TTL_MS) return hit.feed;

  const res = await fetchRawGitHubReleases(repo, { forceRefresh: opts?.forceRefresh, perPage: 10 });
  let feed: UpdateFeed | null = null;
  if (res.ok) {
    const filesByTag = new Map<string, Map<string, string>>();
    for (const rel of res.releases.slice(0, 8)) {
      if (rel.draft || rel.prerelease || !rel.tag_name) continue;
      const assets = (rel.assets || []).filter((a) => a.name && a.browser_download_url);
      filesByTag.set(rel.tag_name, new Map(assets.map((a) => [a.name as string, a.browser_download_url as string])));
      if (feed) continue;
      const asset = assets.find((a) => manifestEdition(a.name as string) === edition);
      if (!asset) continue;
      const manifest = await fetchManifest(asset.browser_download_url as string);
      if (manifest && manifest.edition === edition) feed = { repo, tag: rel.tag_name, manifest, filesByTag };
    }
    if (feed) feed.filesByTag = filesByTag;
  }
  cache.set(key, { at: Date.now(), feed });
  return feed;
}

/** Counts update checks and downloads on the app record, for the admin to see. Never throws. */
export async function recordUpdateEvent(slug: string, field: "checks" | "patchDownloads" | "fullDownloads"): Promise<void> {
  if (!isMongoConfigured()) return;
  try {
    const { apps } = await getApkCollections();
    await apps.updateOne({ slug }, { $inc: { [`updateStats.${field}`]: 1 }, $set: { "updateStats.lastAt": new Date() } });
  } catch {
    /* statistics are optional */
  }
}
