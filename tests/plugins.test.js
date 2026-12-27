// Run from the project folder: node tests/plugins.test.js
const fs = require("fs"), path = require("path"), cp = require("child_process");
let ts;
try { ts = require("typescript"); } catch { ts = require(path.join(cp.execSync("npm root -g").toString().trim(), "typescript")); }
require.extensions[".ts"] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, f);

const lib = (n) => require(path.join(__dirname, "..", "src", "lib", n + ".ts"));
const { parsePluginList, isPluginAsset } = lib("plugins-core");
const { syncAppReleasesFromGitHub } = lib("github-sync");
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };

const asset = (name, i) => ({ id: i, name, size: 1000, browser_download_url: `https://github.com/o/r/releases/download/v1/${name}` });
async function files(repo, names) {
  global.fetch = async () => new Response(JSON.stringify([{ tag_name: "v3.6.0", assets: names.map(asset) }]), { status: 200 });
  const r = await syncAppReleasesFromGitHub({ config: { enabled: true, repo, includeKeywords: [], excludeKeywords: [], includeFormats: ["apk"], includePrereleases: false, maxReleases: 5 }, includeRawUrls: false, forceRefresh: true });
  return r.releases.map((b) => b.fileName);
}

(async () => {
  const plugin = "FocusFlow-Plugin-shield-plus-v3.6.0.apk";
  ok((await files("o/a", ["FocusFlow-v3.6.0-full.apk", plugin, "FocusFlow-plugins.json"])).join() === "FocusFlow-v3.6.0-full.apk", "plugins are not listed as app downloads");
  const other = ["MyEditor-v2.apk", "editor-plugin-git-v2.0.apk"];
  ok((await files("o/b", other)).join() === other.join(), "an app without a plugin list is unchanged, whatever its files are called");
  ok(!isPluginAsset("FocusFlow-v3.6.0-lite.apk", ["FocusFlow-plugins.json"]), "the app itself is never treated as a plugin");
  const entry = { id: "shield", packageName: "sse.world.focusflow.plugin.shield", version: "3.6.0", size: 10, sha256: "a".repeat(64), url: "https://x/" + plugin, minCoreVersion: "3.5.0" };
  ok(parsePluginList({ schema: 1, plugins: [entry] }, new Set([plugin])).length === 1, "a good entry is read");
  ok(parsePluginList({ schema: 1, plugins: [{ ...entry, url: "https://x/../evil.exe" }, { ...entry, sha256: "no" }, null] }, new Set([plugin, "evil.exe"])).length === 0, "bad entries are dropped");
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})();
