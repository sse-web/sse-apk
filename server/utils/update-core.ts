/**
 * The pure rules behind in-app updates (no network, no database), so they can be tested on their own.
 *
 * A release on GitHub carries, for each edition of an app:
 *   - the full APK                              e.g. FocusFlow-v3.2.0-full.apk
 *   - small patches from recent versions        e.g. FocusFlow-v3.2.0-full-from-3.1.0.patch
 *   - a manifest that describes them            e.g. FocusFlow-update-full.json
 * The manifest is written by the app's release workflow (scripts/make-update.py in the app repository), which also checks every
 * patch by rebuilding the APK from it. This site reads the manifest and tells installed apps what is new.
 */

export interface UpdateFile { name: string; size: number; sha256: string }
export interface UpdatePatch extends UpdateFile { fromVersion: string; fromVersionCode: number | null; fromSha256: string; algo: string }
export interface UpdateManifest {
  schema: 1; app: string; edition: string; version: string; versionCode: number;
  apk: UpdateFile; patches: UpdatePatch[]; notes: string;
}

const HEX64 = /^[a-f0-9]{64}$/i;
const VERSION = /^\d+(?:\.\d+){0,3}$/;
const ALGOS = new Set(["bsdiff-bz2"]);

/** "FocusFlow-update-full.json" -> "full". Anything else -> null. */
export function manifestEdition(assetName: string): string | null {
  const m = /(?:^|[-_])update[-_]([a-z0-9]+)\.json$/i.exec(assetName || "");
  return m ? m[1].toLowerCase() : null;
}

/** Only plain .apk and .patch file names may be served, so the file route can never be used to reach anything else. */
export function isSafeFileName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._+-]{0,159}\.(apk|patch)$/.test(name || "") && !name.includes("..");
}

export function compareVersions(a: string, b: string): number {
  const pa = (a.match(/\d+/g) || []).map(Number), pb = (b.match(/\d+/g) || []).map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return 0;
}

const isFile = (f: unknown): f is UpdateFile => {
  const x = f as UpdateFile;
  return !!x && typeof x.name === "string" && isSafeFileName(x.name) && Number.isFinite(x.size) && x.size > 0 && typeof x.sha256 === "string" && HEX64.test(x.sha256);
};

/** Reads a manifest written by the release workflow. Returns null if the important parts are wrong; drops single bad patches. */
export function parseManifest(raw: unknown): UpdateManifest | null {
  const m = raw as Record<string, unknown> | null;
  if (!m || typeof m !== "object" || m.schema !== 1) return null;
  if (typeof m.version !== "string" || !VERSION.test(m.version)) return null;
  if (!Number.isInteger(m.versionCode) || (m.versionCode as number) <= 0) return null;
  if (typeof m.edition !== "string" || !/^[a-z0-9]{1,20}$/i.test(m.edition)) return null;
  if (!isFile(m.apk)) return null;
  const patches: UpdatePatch[] = [];
  for (const p of Array.isArray(m.patches) ? m.patches : []) {
    const x = p as UpdatePatch;
    if (isFile(x) && typeof x.fromVersion === "string" && VERSION.test(x.fromVersion) && typeof x.fromSha256 === "string" && HEX64.test(x.fromSha256)
      && ALGOS.has(x.algo) && x.name.endsWith(".patch") && x.size < (m.apk as UpdateFile).size) {
      patches.push({
        name: x.name, size: x.size, sha256: x.sha256.toLowerCase(), fromVersion: x.fromVersion, fromSha256: x.fromSha256.toLowerCase(), algo: x.algo,
        fromVersionCode: Number.isInteger(x.fromVersionCode) ? x.fromVersionCode : null,
      });
    }
  }
  const apk = m.apk as UpdateFile;
  return {
    schema: 1, app: typeof m.app === "string" ? m.app.slice(0, 60) : "", edition: (m.edition as string).toLowerCase(),
    version: m.version, versionCode: m.versionCode as number,
    apk: { name: apk.name, size: apk.size, sha256: apk.sha256.toLowerCase() }, patches,
    notes: typeof m.notes === "string" ? m.notes.slice(0, 4000) : "",
  };
}

export interface UpdateQuery { version?: string; code?: number }

export interface UpdateAnswer {
  ok: true;
  updateAvailable: boolean;
  latest: {
    version: string; versionCode: number; notes: string;
    apk: { url: string; size: number; sha256: string };
    patches: { fromVersion: string; fromVersionCode: number | null; fromSha256: string; url: string; size: number; sha256: string; algo: string }[];
  } | null;
}

/**
 * What to tell an installed app. `urlFor` turns a file name into a download address (or null if the file is not on the release).
 * The app compares versionCode itself as well, and chooses a patch by the SHA-256 of the APK it has installed.
 */
export function buildUpdateAnswer(m: UpdateManifest, q: UpdateQuery, urlFor: (name: string) => string | null): UpdateAnswer {
  const apkUrl = urlFor(m.apk.name);
  if (!apkUrl) return { ok: true, updateAvailable: false, latest: null };
  const newer = Number.isFinite(q.code) && (q.code as number) > 0 ? m.versionCode > (q.code as number) : q.version ? compareVersions(m.version, q.version) > 0 : true;
  const patches = m.patches
    .map((p) => ({ p, url: urlFor(p.name) }))
    .filter((x): x is { p: UpdatePatch; url: string } => !!x.url)
    .sort((a, b) => Number(b.p.fromVersion === q.version) - Number(a.p.fromVersion === q.version) || (compareVersions(b.p.fromVersion, a.p.fromVersion)))
    .map(({ p, url }) => ({ fromVersion: p.fromVersion, fromVersionCode: p.fromVersionCode, fromSha256: p.fromSha256, url, size: p.size, sha256: p.sha256, algo: p.algo }));
  return {
    ok: true, updateAvailable: newer,
    latest: { version: m.version, versionCode: m.versionCode, notes: m.notes, apk: { url: apkUrl, size: m.apk.size, sha256: m.apk.sha256 }, patches },
  };
}
