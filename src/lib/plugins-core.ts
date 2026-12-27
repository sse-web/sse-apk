/**
 * Companion plugins (pure rules, no network or database).
 *
 * A release opts in by carrying a list such as `FocusFlow-plugins.json` next to files named `FocusFlow-Plugin-<name>-v<version>.apk`.
 * Releases without that list are treated exactly as before, so other apps on this site are not affected.
 */
export interface PluginEntry {
  id: string;
  packageName: string;
  version: string;
  size: number;
  sha256: string;
  fileName: string;
  minCoreVersion: string;
}

export const isPluginListName = (name: string): boolean => /(?:^|[-_])plugins\.json$/i.test(name || "");
const PLUGIN_APK = /^[A-Za-z0-9._]+-plugin-[a-z0-9-]+-v\d+(?:\.\d+){0,3}\.apk$/i;

/** True for a plugin file on a release that has a plugin list. Such files must not be listed as downloads of the app itself. */
export function isPluginAsset(name: string, releaseAssetNames: string[]): boolean {
  return PLUGIN_APK.test(name) && releaseAssetNames.some(isPluginListName);
}

/** Reads the list from the release. Entries that are wrong, or whose file is not on that release, are dropped. */
export function parsePluginList(raw: unknown, assetNames: Set<string>): PluginEntry[] {
  const list = (raw as { schema?: unknown; plugins?: unknown })?.plugins;
  if ((raw as { schema?: unknown })?.schema !== 1 || !Array.isArray(list)) return [];
  const out: PluginEntry[] = [];
  for (const p of list as Record<string, unknown>[]) {
    const str = (k: string) => (typeof p?.[k] === "string" ? (p[k] as string) : "");
    const fileName = str("url").split("/").pop() || "";
    const size = Number(p?.size);
    if (!/^[a-z0-9-]{1,30}$/.test(str("id")) || !/^[a-z0-9_.]{3,120}$/i.test(str("packageName"))) continue;
    if (!/^\d+(?:\.\d+){0,3}$/.test(str("version")) || !/^[a-f0-9]{64}$/i.test(str("sha256")) || !(size > 0)) continue;
    if (!PLUGIN_APK.test(fileName) || !assetNames.has(fileName)) continue;
    out.push({ id: str("id"), packageName: str("packageName"), version: str("version"), size, sha256: str("sha256").toLowerCase(), fileName, minCoreVersion: str("minCoreVersion") || "0" });
  }
  return out;
}
