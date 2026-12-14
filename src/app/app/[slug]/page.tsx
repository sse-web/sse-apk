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
  ExternalLink,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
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
  const wantAutoDownload = sp.get("autoDownload") === "1";

  const [app, setApp] = useState<ApkAppDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedOs, setSelectedOs] = useState<PlatformId>("android");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [copiedSha, setCopiedSha] = useState<string | null>(null);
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
      setSelectedOs(queryOs);
    } else if (osReady && app.availablePlatforms.includes(detectedOs)) {
      setSelectedOs(detectedOs);
    } else if (app.availablePlatforms.length > 0) {
      setSelectedOs(app.availablePlatforms[0]);
    }
  }, [app, queryOs, osReady, detectedOs]);

  const handleDownload = useCallback(
    async (rel: ReleaseBuildDTO) => {
      if (!app) return;
      if (!user) {
        const nextUrl = `/app/${encodeURIComponent(app.slug)}?os=${encodeURIComponent(
          rel.platform
        )}&autoDownload=1`;
        router.push(`/sign-in?next=${encodeURIComponent(nextUrl)}`);
        return;
      }

      setDownloadingId(rel.id);
      setBanner(null);
      try {
        const res = await fetch(
          `/api/downloads/${encodeURIComponent(app.slug)}/${encodeURIComponent(
            rel.id
          )}`,
          { cache: "no-store", credentials: "include" }
        );
        const j = await res.json();
        if (res.status === 401) {
          const nextUrl = `/app/${encodeURIComponent(app.slug)}?os=${encodeURIComponent(
            rel.platform
          )}&autoDownload=1`;
          router.push(`/sign-in?next=${encodeURIComponent(nextUrl)}`);
          return;
        }
        if (!res.ok || !j.downloadUrl) {
          setBanner({ msg: j.error || "Could not start download.", isError: true });
          return;
        }

        const a = document.createElement("a");
        a.href = String(j.downloadUrl);
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.download = String(j.fileName || rel.fileName);
        document.body.appendChild(a);
        a.click();
        a.remove();

        setBanner({
          msg: `Download started for ${rel.fileName} (v${rel.version}).`,
        });
      } catch {
        setBanner({ msg: "Network error starting download.", isError: true });
      } finally {
        setDownloadingId(null);
      }
    },
    [app, user, router]
  );

  // Auto-trigger download when returning from Sign-In with ?autoDownload=1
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
    const targetOs =
      queryOs && app.availablePlatforms.includes(queryOs)
        ? queryOs
        : detectedOs;
    const best = pickBestReleaseForPlatform(app.releases, targetOs);
    if (best) {
      autoTriggeredRef.current = true;
      void handleDownload(best);
    }
  }, [wantAutoDownload, authLoading, user, app, queryOs, detectedOs, handleDownload]);

  const primaryBuild = useMemo(
    () => (app ? pickBestReleaseForPlatform(app.releases, selectedOs) : null),
    [app, selectedOs]
  );

  const osReleases = useMemo(
    () =>
      (app?.releases || [])
        .filter((r) => r.platform === selectedOs)
        .sort((a, b) => Number(b.isLatest) - Number(a.isLatest) || b.createdAt.localeCompare(a.createdAt)),
    [app, selectedOs]
  );

  async function copySha(sha: string) {
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(sha);
      window.setTimeout(() => setCopiedSha(null), 1600);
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

  const activeMeta = PLATFORM_MAP[selectedOs];

  return (
    <div className="space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All SSE APK Downloads
      </Link>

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

      {/* App Header & Primary OS Download Box */}
      <section className="apk-hero space-y-6 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="flex items-start gap-4">
            <AppIconBadge
              name={app.name}
              accent={app.accent}
              icon={app.icon}
              iconSvg={app.iconSvg}
              size="lg"
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="apk-text-primary text-2xl font-black tracking-tight sm:text-3xl">
                  {app.name}
                </h1>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                  {app.category}
                </span>
              </div>
              <p className="apk-text-secondary max-w-2xl text-xs leading-relaxed sm:text-sm">
                {app.description || app.tagline}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                <span className="apk-text-muted font-mono">
                  {app.totalDownloads} total downloads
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

          {/* Smart Primary Download CTA */}
          {primaryBuild && (
            <div className="apk-inset flex w-full flex-col gap-2 rounded-2xl p-4 lg:w-80 lg:shrink-0">
              <div className="flex items-center justify-between text-[11px]">
                <span
                  className="inline-flex items-center gap-1.5 font-extrabold"
                  style={{ color: activeMeta.accent }}
                >
                  <PlatformIcon platform={selectedOs} className="h-3.5 w-3.5" />
                  {activeMeta.label} Build
                </span>
                <span className="apk-text-muted font-mono">
                  v{primaryBuild.version} · {primaryBuild.fileSize}
                </span>
              </div>

              <button
                type="button"
                disabled={downloadingId === primaryBuild.id}
                onClick={() => void handleDownload(primaryBuild)}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {downloadingId === primaryBuild.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : user ? (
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

        {/* Dynamic OS Switcher Tabs */}
        <div className="apk-divider space-y-2 border-t pt-5">
          <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
            Switch Operating System
          </div>
          <div className="flex flex-wrap gap-2">
            {app.availablePlatforms.map((plat) => {
              const meta = PLATFORM_MAP[plat];
              const active = plat === selectedOs;
              const isDetected = osReady && plat === detectedOs;
              const count = app.releases.filter((r) => r.platform === plat).length;
              return (
                <button
                  key={plat}
                  type="button"
                  onClick={() => setSelectedOs(plat)}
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
          </div>
        </div>
      </section>

      {/* Platform Install Tip */}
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

      {/* All Files for Selected OS */}
      <section className="space-y-3">
        <h2 className="apk-text-primary flex items-center gap-2 text-base font-black">
          <PlatformIcon platform={selectedOs} className="h-4.5 w-4.5 text-emerald-400" />
          {activeMeta.label} Files &amp; Versions ({osReleases.length})
        </h2>

        {osReleases.length === 0 ? (
          <div className="apk-card apk-text-muted rounded-2xl p-8 text-center text-xs">
            No files uploaded for {activeMeta.label} yet.
          </div>
        ) : (
          <div className="space-y-3">
            {osReleases.map((rel) => (
              <div
                key={rel.id}
                className="apk-card space-y-3 rounded-2xl p-5"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="apk-text-primary font-mono text-sm font-black">
                        v{rel.version}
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
                      <span>{rel.fileName}</span>
                      <span>· {rel.fileSize}</span>
                      {rel.minOsVersion && <span>· {rel.minOsVersion}</span>}
                      <span>· {rel.downloadCount} downloads</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={downloadingId === rel.id}
                    onClick={() => void handleDownload(rel)}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {downloadingId === rel.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : user ? (
                      <Download className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    {user ? "Download" : "Sign in to Download"}
                  </button>
                </div>

                {rel.changelog && (
                  <p className="apk-inset apk-text-secondary whitespace-pre-wrap rounded-xl p-3 text-xs leading-relaxed">
                    {rel.changelog}
                  </p>
                )}

                {rel.sha256 && (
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
                )}
              </div>
            ))}
          </div>
        )}
      </section>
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
