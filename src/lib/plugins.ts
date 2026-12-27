import { fetchRawGitHubReleases, normalizeGitHubRepoSlug } from "@/lib/github-sync";
import { isPluginListName, parsePluginList, type PluginEntry } from "@/lib/plugins-core";

export interface PluginFeed {
  tag: string;
  plugins: PluginEntry[];
  /** file name -> GitHub download address */
  files: Map<string, string>;
}

const TTL_MS = 3 * 60 * 1000;
const cache = new Map<string, { at: number; feed: PluginFeed | null }>();

export function invalidatePluginCache(): void {
  cache.clear();
}

/** The newest published release that has a plugin list, or null. */
export async function loadPluginFeed(repoInput: string): Promise<PluginFeed | null> {
  const repo = normalizeGitHubRepoSlug(repoInput);
  if (!repo) return null;
  const key = repo.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.feed;

  const res = await fetchRawGitHubReleases(repo, { perPage: 10 });
  if (!res.ok) return hit?.feed ?? null;
  let feed: PluginFeed | null = null;
  for (const rel of res.releases.slice(0, 8)) {
    if (rel.draft || rel.prerelease || !rel.tag_name) continue;
    const files = new Map((rel.assets || []).filter((a) => a.name && a.browser_download_url).map((a) => [a.name as string, a.browser_download_url as string]));
    const listName = Array.from(files.keys()).find(isPluginListName);
    if (!listName) continue;
    try {
      const r = await fetch(files.get(listName)!, { cache: "no-store", headers: { "User-Agent": "sse-apk-plugins" }, signal: AbortSignal.timeout(8000) });
      const text = r.ok ? await r.text() : "";
      if (!text || text.length > 100_000) continue;
      const plugins = parsePluginList(JSON.parse(text), new Set(files.keys()));
      if (plugins.length) { feed = { tag: rel.tag_name, plugins, files }; break; }
    } catch {
      /* try the release before this one */
    }
  }
  cache.set(key, { at: Date.now(), feed });
  return feed;
}
