import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  fetchRawGitHubReleases,
  normalizeGitHubRepoSlug,
} from "@/lib/github-sync";
import {
  compareVersionsDesc,
  inferPlatformAndFormatFromFilename,
  isInstallableReleaseAsset,
} from "@/lib/platforms";
import { slugifyApp } from "@/lib/apps-store";
import type { PlatformId } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

function buildGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "SSE-Store-Schema-Fetcher/2.4",
  };
  const token = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "").trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function fetchRawJsonFile(
  repo: string,
  branch: string,
  path: string
): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${repo}/${branch}/${path}`,
      {
        headers: { "User-Agent": "SSE-Store-Schema-Fetcher/2.4" },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data && typeof data === "object" && !Array.isArray(data)) {
      return data as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: NO_CACHE }
    );
  }

  const body = (await req.json().catch(() => null)) as { repo?: string } | null;
  const repo = normalizeGitHubRepoSlug(body?.repo || "");
  if (!repo) {
    return NextResponse.json(
      { error: "Enter a valid GitHub repository (owner/repo or URL)." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const headers = buildGitHubHeaders();
  const repoRes = await fetch(`https://api.github.com/repos/${repo}`, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);

  if (!repoRes || !repoRes.ok) {
    return NextResponse.json(
      { error: `Could not fetch GitHub repository "${repo}".` },
      { status: 404, headers: NO_CACHE }
    );
  }

  const repoMeta = (await repoRes.json()) as Record<string, unknown>;
  const defaultBranch = String(repoMeta.default_branch || "main");
  const repoName = String(repoMeta.name || repo.split("/")[1] || "SSE App");
  const repoDesc = String(repoMeta.description || "").trim();
  const homepage =
    typeof repoMeta.homepage === "string" &&
    /^https?:\/\//i.test(repoMeta.homepage.trim())
      ? repoMeta.homepage.trim()
      : "";
  const topics = Array.isArray(repoMeta.topics)
    ? repoMeta.topics.map((t) => String(t)).filter(Boolean)
    : [];

  // Fetch optional manifest files + releases in parallel
  const [sseStoreJson, sseAppJson, appJson, pkgJson, rawReleases] =
    await Promise.all([
      fetchRawJsonFile(repo, defaultBranch, "sse-store.json"),
      fetchRawJsonFile(repo, defaultBranch, "sse-app.json"),
      fetchRawJsonFile(repo, defaultBranch, "app.json"),
      fetchRawJsonFile(repo, defaultBranch, "package.json"),
      fetchRawGitHubReleases(repo, { forceRefresh: true, perPage: 30 }),
    ]);

  const manifest = sseStoreJson || sseAppJson || null;
  const expo =
    appJson?.expo && typeof appJson.expo === "object"
      ? (appJson.expo as Record<string, unknown>)
      : appJson;

  // Sort releases by published_at/created_at descending, then semver descending
  const sortedReleases = [...rawReleases.releases]
    .filter((r) => !r.draft)
    .sort((a, b) => {
      const ta = Date.parse(String(a.published_at || a.created_at || "")) || 0;
      const tb = Date.parse(String(b.published_at || b.created_at || "")) || 0;
      if (tb !== ta) return tb - ta;
      const va = String(a.tag_name || "").replace(/^v/i, "");
      const vb = String(b.tag_name || "").replace(/^v/i, "");
      return compareVersionsDesc(va, vb);
    });

  const latestStable =
    sortedReleases.find((r) => !r.prerelease) || sortedReleases[0] || null;

  const detectedPlatforms = new Set<PlatformId>();
  for (const rel of sortedReleases.slice(0, 10)) {
    for (const asset of rel.assets || []) {
      const name = String(asset.name || "");
      if (name && isInstallableReleaseAsset(name)) {
        const inf = inferPlatformAndFormatFromFilename(name);
        detectedPlatforms.add(inf.platform);
      }
    }
  }

  const expoAndroid =
    expo?.android && typeof expo.android === "object"
      ? (expo.android as Record<string, unknown>)
      : null;

  const name =
    String(
      manifest?.name ||
        expo?.name ||
        pkgJson?.displayName ||
        repoName.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    ).trim();

  const slug = slugifyApp(
    String(manifest?.slug || expo?.slug || repoName || name)
  );

  const tagline = String(
    manifest?.tagline ||
      manifest?.shortDescription ||
      expo?.description ||
      pkgJson?.description ||
      repoDesc ||
      ""
  )
    .trim()
    .slice(0, 160);

  const description = String(
    manifest?.description || repoDesc || tagline || ""
  ).trim();

  const packageName = String(
    manifest?.packageName ||
      manifest?.package ||
      expoAndroid?.package ||
      ""
  ).trim();

  const minAndroidVersion = String(
    manifest?.minAndroidVersion ||
      (detectedPlatforms.has("android") ? "Android 8.0+" : "")
  ).trim();

  const category = String(manifest?.category || "SSE App").trim();
  const contentRating = String(manifest?.contentRating || "Everyone").trim();

  let icon = String(manifest?.icon || "").trim();
  if (!icon && typeof expo?.icon === "string" && expo.icon.trim()) {
    const relIcon = expo.icon.trim().replace(/^\.\//, "");
    if (/^https?:\/\//i.test(relIcon)) {
      icon = relIcon;
    } else {
      icon = `https://raw.githubusercontent.com/${repo}/${defaultBranch}/${relIcon}`;
    }
  }

  const manifestTags = Array.isArray(manifest?.tags)
    ? manifest.tags.map((t) => String(t).trim()).filter(Boolean)
    : [];
  const tags = Array.from(new Set([...manifestTags, ...topics])).slice(0, 10);

  const createdRaw = String(
    manifest?.releasedAt || repoMeta.created_at || new Date().toISOString()
  );
  const releasedAt = /^\d{4}-\d{2}-\d{2}/.test(createdRaw)
    ? createdRaw.slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  const whatsNew = String(latestStable?.body || "").trim().slice(0, 4000);
  const latestVersion = String(latestStable?.tag_name || "")
    .trim()
    .replace(/^v/i, "");

  return NextResponse.json(
    {
      ok: true,
      repo,
      source: sseStoreJson
        ? "sse-store.json"
        : sseAppJson
          ? "sse-app.json"
          : appJson
            ? "app.json"
            : pkgJson
              ? "package.json"
              : "github-repo",
      schema: {
        name,
        slug,
        tagline,
        description,
        category,
        packageName,
        minAndroidVersion,
        contentRating,
        releasedAt,
        websiteUrl: String(manifest?.websiteUrl || homepage || "").trim(),
        githubUrl: `https://github.com/${repo}`,
        icon,
        tags,
        whatsNew,
        latestVersion,
        availablePlatforms: Array.from(detectedPlatforms),
        githubSyncRepo: repo,
      },
    },
    { headers: NO_CACHE }
  );
}
