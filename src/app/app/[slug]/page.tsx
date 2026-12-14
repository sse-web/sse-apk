"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Info,
  Layers,
  Lock,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { ChecksumVerifier } from "@/components/ChecksumVerifier";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { PlatformIcon } from "@/components/PlatformIcon";
import {
  PLATFORM_MAP,
  formatExtLabel,
  pickBestReleaseForPlatform,
} from "@/lib/platforms";
import type { ApkAppDTO, PlatformId, ReleaseBuildDTO } from "@/lib/types";

function AppDetailInner() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const sp = useSearchParams();
  const { user, loading: authLoading, detectedOs, osReady } = useApkAuth();

  const slug = decodeURIComponent(params?.slug || "");
  const queryOs = (sp.get("os") || "").trim().toLowerCase() as PlatformId;
  const queryReleaseId = (sp.get("release") || "").trim();
  const wantAutoDownload = sp.get("autoDownload") === "1";

  const [app, setApp] = useState<ApkAppDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTab, setSelectedTab] = useState<PlatformId | "all">("android");
  const [copiedSha, setCopiedSha] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ msg: string; isError?: boolean } | null>(
    null
  );
  const autoTriggeredRef = useRef(false);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetch(`/api/apps/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setApp((d?.app as ApkAppDTO) || null))
      .catch(() => setApp(null))
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    if (!app) return;
    if (queryOs && app.availablePlatforms.includes(queryOs)) {
      setSelectedTab(queryOs);
    } else if (osReady && app.availablePlatforms.includes(detectedOs)) {
      setSelectedTab(detectedOs);
    } else if (app.availablePlatforms.length > 0) {
      setSelectedTab(app.availablePlatforms[0]);
    }
  }, [app, queryOs, osReady, detectedOs]);

  const handleDownload = useCallback(
    (rel: ReleaseBuildDTO) => {
      if (!app) return;
      if (!user) {
        const nextUrl = `/app/${encodeURIComponent(app.slug)}?os=${encodeURIComponent(
          rel.platform
        )}&release=${encodeURIComponent(rel.id)}&autoDownload=1`;
        router.push(`/sign-in?next=${encodeURIComponent(nextUrl)}`);
        return;
      }

      // Download strictly via our own /api/download streaming proxy
      const apiUrl = `/api/download?app=${encodeURIComponent(
        app.slug
      )}&release=${encodeURIComponent(rel.id)}&os=${encodeURIComponent(
        rel.platform
      )}`;
      window.location.assign(apiUrl);

      setBanner({
        msg: `Download started for ${rel.fileName} (v${rel.version}) via /api/download.`,
      });
    },
    [app, user, router]
  );

  // Resume download automatically after signing in
  useEffect(() => {
    if (
      !wantAutoDownload ||
      autoTriggeredRef.current ||
      authLoading ||
      !user ||
      !app
    ) {
      return;
    }
    const targetRelease = queryReleaseId
      ? app.releases.find((r) => r.id === queryReleaseId) || null
      : null;
    const targetOs =
      queryOs && app.availablePlatforms.includes(queryOs)
        ? queryOs
        : detectedOs;
    const best =
      targetRelease || pickBestReleaseForPlatform(app.releases, targetOs);
    if (best) {
      autoTriggeredRef.current = true;
      handleDownload(best);
    }
  }, [
    wantAutoDownload,
    authLoading,
    user,
    app,
    queryOs,
    queryReleaseId,
    detectedOs,
    handleDownload,
  ]);

  const activePlatformForPrimary: PlatformId =
    selectedTab === "all"
      ? osReady && app?.availablePlatforms.includes(detectedOs)
        ? detectedOs
        : app?.availablePlatforms[0] || "android"
      : selectedTab;

  const primaryBuild = useMemo(
    () =>
      app
        ? pickBestReleaseForPlatform(app.releases, activePlatformForPrimary)
        : null,
    [app, activePlatformForPrimary]
  );

  const visibleReleases = useMemo(() => {
    const list =
      selectedTab === "all"
        ? app?.releases || []
        : (app?.releases || []).filter((r) => r.platform === selectedTab);
    return [...list].sort(
      (a, b) =>
        Number(b.isLatest) - Number(a.isLatest) ||
        b.createdAt.localeCompare(a.createdAt)
    );
  }, [app, selectedTab]);

  async function copySha(sha: string) {
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(sha);
      window.setTimeout(() => setCopiedSha(null), 1600);
    } catch {
      /* ignore */
    }
  }

  async function shareLink() {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/app/${encodeURIComponent(
      slug
    )}?os=${encodeURIComponent(activePlatformForPrimary)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1600);
    } catch {
      /* ignore */
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="apk-card h-10 w-40 animate-pulse rounded-xl" />
        <div className="apk-card h-72 animate-pulse rounded-3xl" />
      </div>
    );
  }

  if (!app) {
    return (
      <div className="apk-card mx-auto mt-10 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <AlertTriangle className="mx-auto h-9 w-9 text-amber-400" />
        <h1 className="apk-text-primary text-lg font-black">App Not Found</h1>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to SSE APK
        </Link>
      </div>
    );
  }

  const activeMeta = PLATFORM_MAP[activePlatformForPrimary];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All SSE APK Downloads
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void shareLink()}
            className="apk-inset apk-text-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold hover:border-emerald-500 hover:text-emerald-400"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Link Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </>
            )}
          </button>

          {user?.isAdmin && (
            <Link
              href={`/app/${encodeURIComponent(app.slug)}/edit`}
              className="apk-inset apk-text-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold hover:border-sky-500"
            >
              <Edit3 className="h-3.5 w-3.5 text-sky-400" />
              Edit App
            </Link>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`apk-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold ${
            banner.isError
              ? "border-rose-500/40 text-rose-400"
              : "border-emerald-500/40 text-emerald-400"
          }`}
        >
          {banner.isError ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{banner.msg}</span>
        </div>
      )}

      {/* App Header & Primary Download Box */}
      <section className="apk-hero space-y-6 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="flex min-w-0 items-start gap-4">
            <AppIconBadge
              name={app.name}
              accent={app.accent}
              icon={app.icon}
              iconSvg={app.iconSvg}
              size="lg"
            />
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="apk-text-primary text-2xl font-black tracking-tight sm:text-3xl">
                  {app.name}
                </h1>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                  {app.category}
                </span>
              </div>
              {app.tagline && (
                <p className="apk-text-secondary max-w-2xl text-xs font-semibold sm:text-sm">
                  {app.tagline}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                <span className="apk-text-muted font-mono">
                  {app.totalDownloads} downloads
                </span>
                {app.websiteUrl && (
                  <a
                    href={app.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-emerald-400 hover:underline"
                  >
                    Website
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {app.githubUrl && (
                  <a
                    href={app.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="apk-text-secondary inline-flex items-center gap-1 font-bold hover:text-emerald-400"
                  >
                    GitHub
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {primaryBuild && (
            <div className="apk-inset flex w-full flex-col gap-2 rounded-2xl p-4 lg:w-80 lg:shrink-0">
              <div className="flex items-center justify-between text-[11px]">
                <span
                  className="inline-flex items-center gap-1.5 font-extrabold"
                  style={{ color: activeMeta.accent }}
                >
                  <PlatformIcon
                    platform={activePlatformForPrimary}
                    className="h-3.5 w-3.5"
                  />
                  {activeMeta.label} Build
                </span>
                <span className="apk-text-muted font-mono">
                  v{primaryBuild.version} · {primaryBuild.fileSize}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleDownload(primaryBuild)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-500"
              >
                {user ? (
                  <Download className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                {user
                  ? `Download for ${activeMeta.shortLabel} (${formatExtLabel(
                      primaryBuild.fileFormat
                    )})`
                  : `Sign in to Download (${formatExtLabel(
                      primaryBuild.fileFormat
                    )})`}
              </button>

              <div className="apk-text-muted truncate text-center font-mono text-[10px]">
                {primaryBuild.fileName}
              </div>
            </div>
          )}
        </div>

        {/* Full Markdown App Description */}
        {app.description && app.description !== app.tagline && (
          <div className="apk-divider border-t pt-4">
            <MarkdownViewer content={app.description} />
          </div>
        )}

        {/* Screenshots Gallery */}
        {app.screenshots && app.screenshots.length > 0 && (
          <div className="apk-divider space-y-2 border-t pt-4">
            <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
              Screenshots
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {app.screenshots.map((url, idx) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setLightboxImg(url)}
                  className="apk-inset h-36 shrink-0 cursor-pointer overflow-hidden rounded-2xl transition hover:border-emerald-500"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`${app.name} screenshot ${idx + 1}`}
                    className="h-full w-auto object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Dynamic OS Switcher Tabs + All Platforms */}
        <div className="apk-divider space-y-2 border-t pt-5">
          <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
            Switch Operating System
          </div>
          <div className="flex flex-wrap gap-2">
            {app.availablePlatforms.map((plat) => {
              const meta = PLATFORM_MAP[plat];
              const active = plat === selectedTab;
              const isDetected = osReady && plat === detectedOs;
              const count = app.releases.filter((r) => r.platform === plat).length;
              return (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setSelectedTab(plat)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? "border-emerald-500 bg-emerald-500/18 text-emerald-400"
                      : "apk-inset apk-text-secondary hover:border-emerald-500/45"
                  }`}
                >
                  <PlatformIcon platform={plat} className="h-4 w-4 shrink-0" />
                  <span>{meta.label}</span>
                  <span className="rounded-md bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">
                    {count}
                  </span>
                  {isDetected && (
                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-cyan-400">
                      Detected
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedTab("all")}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
                selectedTab === "all"
                  ? "border-emerald-500 bg-emerald-500/18 text-emerald-400"
                  : "apk-inset apk-text-secondary hover:border-emerald-500/45"
              }`}
            >
              <Layers className="h-4 w-4 shrink-0" />
              <span>All Files</span>
              <span className="rounded-md bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">
                {app.releases.length}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Install Guide */}
      {selectedTab !== "all" && (
        <div className="apk-card flex items-start gap-3 rounded-2xl p-4 text-xs">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
          <div className="space-y-0.5">
            <div className="apk-text-primary font-extrabold">
              {activeMeta.label} Installation Guide
            </div>
            <p className="apk-text-muted leading-relaxed">
              {activeMeta.installNote}
            </p>
          </div>
        </div>
      )}

      {/* Release Files & Shiki Markdown Changelogs */}
      <section className="space-y-3">
        <h2 className="apk-text-primary flex items-center gap-2 text-base font-black">
          {selectedTab === "all" ? (
            <Layers className="h-4.5 w-4.5 text-emerald-400" />
          ) : (
            <PlatformIcon
              platform={selectedTab}
              className="h-4.5 w-4.5 text-emerald-400"
            />
          )}
          {selectedTab === "all"
            ? `All Platform Files (${visibleReleases.length})`
            : `${activeMeta.label} Files & Versions (${visibleReleases.length})`}
        </h2>

        {visibleReleases.length === 0 ? (
          <div className="apk-card apk-text-muted rounded-2xl p-8 text-center text-xs">
            No files uploaded for this platform yet.
          </div>
        ) : (
          <div className="space-y-4">
            {visibleReleases.map((rel) => (
              <div
                key={rel.id}
                className="apk-card space-y-3.5 rounded-3xl p-5"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="apk-text-primary font-mono text-sm font-black">
                        v{rel.version}
                      </span>
                      <span className="apk-inset inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold">
                        <PlatformIcon
                          platform={rel.platform}
                          className="h-3 w-3"
                        />
                        {PLATFORM_MAP[rel.platform].shortLabel}
                      </span>
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-extrabold text-emerald-400">
                        {formatExtLabel(rel.fileFormat)}
                      </span>
                      <span className="apk-inset apk-text-secondary rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                        {rel.arch}
                      </span>
                      {rel.isLatest && (
                        <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] font-extrabold text-cyan-400">
                          Latest
                        </span>
                      )}
                      {rel.isPrerelease && (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-400">
                          Pre-release
                        </span>
                      )}
                    </div>
                    <div className="apk-text-muted flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="break-all">{rel.fileName}</span>
                      <span>· {rel.fileSize}</span>
                      {rel.minOsVersion && <span>· {rel.minOsVersion}</span>}
                      <span>· {rel.downloadCount} downloads</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownload(rel)}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-500"
                  >
                    {user ? (
                      <Download className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    {user ? "Download" : "Sign in to Download"}
                  </button>
                </div>

                {/* Proper Shiki-Powered Markdown Changelog Reader */}
                {rel.changelog && (
                  <div className="apk-inset rounded-2xl p-4 sm:p-5">
                    <MarkdownViewer content={rel.changelog} />
                  </div>
                )}

                {/* SHA-256 Checksum + Local In-Browser Verifier */}
                {rel.sha256 && (
                  <div className="space-y-2">
                    <div className="apk-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]">
                      <span className="apk-text-muted inline-flex min-w-0 items-center gap-1.5 font-mono">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span className="truncate">SHA-256: {rel.sha256}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void copySha(rel.sha256!)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-bold text-emerald-400"
                      >
                        {copiedSha === rel.sha256 ? (
                          <>
                            <Check className="h-3 w-3" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <ChecksumVerifier
                      expectedSha256={rel.sha256}
                      fileName={rel.fileName}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Screenshot Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-[1400] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            aria-label="Close preview"
            className="fixed right-4 top-4 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-slate-900/90 text-white"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImg}
            alt="App screenshot preview"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-full rounded-2xl border border-slate-700 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}

export default function AppDetailPage() {
  return (
    <Suspense
      fallback={<div className="apk-card h-80 animate-pulse rounded-3xl" />}
    >
      <AppDetailInner />
    </Suspense>
  );
}
