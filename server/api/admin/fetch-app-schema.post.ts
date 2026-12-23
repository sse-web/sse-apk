import { defineEventHandler, readBody, setHeader, setResponseStatus } from "h3";
import { getSession } from "../../utils/auth";
import {
  normalizeGitHubRepoSlug,
  syncAppReleasesFromGitHub,
} from "../../utils/github-sync";
import {
  DEFAULT_SYNC_FORMATS,
  compareVersionsDesc,
} from "../../../shared/utils/platforms";
import { slugifyApp } from "../../utils/apps-store";

async function fetchJsonFromGitHubRaw(
  repo: string,
  branch: string,
  filePath: string,
  headers: Record<string, string>
): Promise<Record<string, any> | null> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${filePath}`,
      { headers, signal: AbortSignal.timeout(7_000) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  if (!sess) {
    setResponseStatus(event, 401);
    return { error: "Sign in to fetch app schema." };
  }

  const body = (await readBody(event).catch(() => ({}))) as Record<string, unknown>;
  const repo = normalizeGitHubRepoSlug(String(body.repo || ""));
  if (!repo) {
    setResponseStatus(event, 400);
    return { error: "Enter a valid GitHub repository (owner/repo or URL)." };
  }

  const token = (process.env.GITHUB_TOKEN || "").trim();
  const apiHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "SSE-Store-Schema-Fetcher/1.0",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const rawHeaders: Record<string, string> = {
    "User-Agent": "SSE-Store-Schema-Fetcher/1.0",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  // 1. Fetch repository metadata
  let repoMeta: Record<string, any> | null = null;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}`, {
      headers: apiHeaders,
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      repoMeta = (await res.json()) as Record<string, any>;
    }
  } catch {
    /* non-fatal */
  }

  const defaultBranch = String(repoMeta?.default_branch || "main");

  // 2. Parallel fetch schema manifests + latest GitHub release
  const [sseStoreJson, sseAppJson, appJson, pkgJson, synced] = await Promise.all([
    fetchJsonFromGitHubRaw(repo, defaultBranch, "sse-store.json", rawHeaders),
    fetchJsonFromGitHubRaw(repo, defaultBranch, "sse-app.json", rawHeaders),
    fetchJsonFromGitHubRaw(repo, defaultBranch, "app.json", rawHeaders),
    fetchJsonFromGitHubRaw(repo, defaultBranch, "package.json", rawHeaders),
    syncAppReleasesFromGitHub({
      config: {
        enabled: true,
        repo,
        includeKeywords: [],
        excludeKeywords: [],
        includeFormats: [...DEFAULT_SYNC_FORMATS],
        includePrereleases: true,
        maxReleases: 15,
      },
      includeRawUrls: false,
      forceRefresh: true,
    }).catch(() => null),
  ]);

  const sourcesFound: string[] = [];
  if (repoMeta) sourcesFound.push("GitHub Repo");
  if (sseStoreJson) sourcesFound.push("sse-store.json");
  if (sseAppJson) sourcesFound.push("sse-app.json");
  if (appJson) sourcesFound.push("app.json");
  if (pkgJson) sourcesFound.push("package.json");

  const customManifest = sseStoreJson || sseAppJson || {};
  const expo = appJson?.expo && typeof appJson.expo === "object" ? appJson.expo : appJson || {};

  // Pick most recent release by date/time descending, then semver
  const sortedReleases = [...(synced?.releases || [])]
    .filter((r) => !r.isDeprecated)
    .sort((a, b) => {
      const tA = Date.parse(a.createdAt || "") || 0;
      const tB = Date.parse(b.createdAt || "") || 0;
      if (tB !== tA) return tB - tA;
      return compareVersionsDesc(a.version, b.version);
    });
  const latestRel = sortedReleases[0] || null;
  if (latestRel) sourcesFound.push(`Release v${latestRel.version}`);

  const rawName =
    customManifest.name ||
    expo.name ||
    pkgJson?.displayName ||
    repoMeta?.name ||
    repo.split("/")[1] ||
    "";

  const cleanName = String(rawName)
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();

  const rawSlug = customManifest.slug || expo.slug || slugifyApp(String(rawName));
  const tagline = String(
    customManifest.tagline ||
      expo.description ||
      repoMeta?.description ||
      pkgJson?.description ||
      ""
  )
    .trim()
    .slice(0, 160);

  const description = String(
    customManifest.description ||
      repoMeta?.description ||
      pkgJson?.description ||
      ""
  ).trim();

  const packageName = String(
    customManifest.packageName ||
      expo?.android?.package ||
      expo?.ios?.bundleIdentifier ||
      ""
  ).trim();

  const minAndroidVersion = String(
    customManifest.minAndroidVersion ||
      (expo?.android?.minSdkVersion ? `Android SDK ${expo.android.minSdkVersion}+` : "") ||
      "Android 8.0+"
  ).trim();

  const tagsSet = new Set<string>();
  const addTags = (arr: unknown) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      const s = String(item || "").trim();
      if (s && s.length <= 32) tagsSet.add(s);
    }
  };
  addTags(customManifest.tags);
  addTags(repoMeta?.topics);
  addTags(pkgJson?.keywords);

  // Resolve icon URL from custom manifest or Expo app.json relative path
  let iconUrl: string | null = null;
  const rawIcon = customManifest.icon || expo?.android?.adaptiveIcon?.foregroundImage || expo?.icon;
  if (typeof rawIcon === "string" && rawIcon.trim()) {
    const trimmed = rawIcon.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      iconUrl = trimmed;
    } else if (!trimmed.startsWith("data:")) {
      const relPath = trimmed.replace(/^\.?\//, "");
      iconUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(defaultBranch)}/${relPath}`;
    }
  }

  const websiteUrl =
    typeof customManifest.websiteUrl === "string" && /^https?:\/\//i.test(customManifest.websiteUrl)
      ? customManifest.websiteUrl
      : typeof repoMeta?.homepage === "string" && /^https?:\/\//i.test(repoMeta.homepage)
        ? repoMeta.homepage
        : "";

  const whatsNew = latestRel
    ? String(synced?.releaseNotes?.[latestRel.version] || latestRel.changelog || "").trim()
    : "";

  const releasedAt = repoMeta?.created_at
    ? new Date(repoMeta.created_at).toISOString().slice(0, 10)
    : latestRel?.createdAt
      ? new Date(latestRel.createdAt).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  const availablePlatforms = Array.from(
    new Set((synced?.releases || []).filter((r) => !r.isDeprecated).map((r) => r.platform))
  );

  return {
    ok: true,
    repo,
    sourcesFound,
    schema: {
      name: cleanName,
      slug: slugifyApp(rawSlug),
      tagline,
      description,
      packageName,
      minAndroidVersion,
      category: String(customManifest.category || "SSE App").trim(),
      contentRating: String(customManifest.contentRating || "Everyone").trim(),
      accent:
        typeof customManifest.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(customManifest.accent)
          ? customManifest.accent
          : "#10b981",
      tags: Array.from(tagsSet).slice(0, 10),
      websiteUrl,
      githubUrl: `https://github.com/${repo}`,
      icon: iconUrl,
      whatsNew,
      releasedAt,
      latestVersion: latestRel?.version || String(expo.version || pkgJson?.version || ""),
      availablePlatforms,
    },
  };
});
