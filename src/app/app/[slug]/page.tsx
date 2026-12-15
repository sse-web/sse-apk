"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Info,
  Layers,
  Lock,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { ChecksumVerifier } from "@/components/ChecksumVerifier";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { PlatformIcon } from "@/components/PlatformIcon";
import { QrDownloadModal } from "@/components/QrDownloadModal";
import {
  PLATFORM_MAP,
  formatExtLabel,
  pickBestReleaseForPlatform,
} from "@/lib/platforms";
import type { ApkAppDTO, FileFormat, PlatformId, ReleaseBuildDTO } from "@/lib/types";

interface VersionGroup {
  version: string;
  createdAt: string;
  isLatest: boolean;
  isPrerelease: boolean;
  notes: string;
  files: ReleaseBuildDTO[];
}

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
  const [syncing, setSyncing] = useState(false);

  const [selectedTab, setSelectedTab] = useState<PlatformId | "all">("android");
  const [selectedEdition, setSelectedEdition] = useState<string>("all");
  const [selectedFormat, setSelectedFormat] = useState<FileFormat | "all">("all");
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(() => new Set());
  const [expandedShaId, setExpandedShaId] = useState<string | null>(null);

  const [copiedSha, setCopiedSha] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [banner, setBanner] = useState<{ msg: string; isError?: boolean } | null>(
    null
  );
  const autoTriggeredRef = useRef(false);

  const loadApp = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const r = await fetch(`/api/apps/${encodeURIComponent(slug)}`, {
        cache: "no-store",
      });
      const d = r.ok ? await r.json() : null;
      setApp((d?.app as ApkAppDTO) || null);
    } catch {
      setApp(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadApp();
  }, [loadApp]);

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

  async function handleAdminSyncNow() {
    if (!app || syncing) return;
    setSyncing(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/sync", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: app.slug }),
      });
      const j = await res.json();
      if (!res.ok) {
        setBanner({ msg: j.error || "Sync failed.", isError: true });
        return;
      }
      await loadApp();
      setBanner({
        msg: `Synced live from GitHub (${j.fileCount} matching file${
          j.fileCount === 1 ? "" : "s"
        }).`,
      });
    } catch {
      setBanner({ msg: "Network error during GitHub sync.", isError: true });
    } finally {
      setSyncing(false);
    }
  }

  const activePlatformForPrimary: PlatformId =
    selectedTab === "all"
      ? osReady && app?.availablePlatforms.includes(detectedOs)
        ? detectedOs
        : app?.availablePlatforms[0] || "android"
      : selectedTab;

  const primaryBuild = useMemo(
    () =>
      app
        ? pickBestReleaseForPlatform(
            app.releases,
            activePlatformForPrimary,
            selectedEdition !== "all" ? selectedEdition : null
          )
        : null,
    [app, activePlatformForPrimary, selectedEdition]
  );

  // Filter releases by OS tab, Edition pill, and Format pill
  const tabReleases = useMemo(() => {
    if (!app) return [];
    return selectedTab === "all"
      ? app.releases
      : app.releases.filter((r) => r.platform === selectedTab);
  }, [app, selectedTab]);

  const availableEditions = useMemo(() => {
    const list = Array.from(
      new Set(tabReleases.map((r) => r.edition).filter(Boolean))
    );
    return list.sort((a, b) =>
      a === "Standard" ? -1 : b === "Standard" ? 1 : a.localeCompare(b)
    );
  }, [tabReleases]);

  const availableFormats = useMemo(() => {
    return Array.from(
      new Set(tabReleases.map((r) => r.fileFormat))
    ) as FileFormat[];
  }, [tabReleases]);

  // Group filtered releases cleanly by Version so Release Notes are NEVER repeated on every file!
  const versionGroups = useMemo<VersionGroup[]>(() => {
    if (!app) return [];
    const filtered = tabReleases.filter((r) => {
      if (selectedEdition !== "all" && r.edition !== selectedEdition) return false;
      if (selectedFormat !== "all" && r.fileFormat !== selectedFormat) return false;
      return true;
    });

    const map = new Map<string, VersionGroup>();
    for (const rel of filtered) {
      const ver = rel.version || "1.0.0";
      let grp = map.get(ver);
      if (!grp) {
        const sharedNotes =
          app.releaseNotes?.[ver] || rel.changelog || "";
        grp = {
          version: ver,
          createdAt: rel.createdAt,
          isLatest: rel.isLatest,
          isPrerelease: rel.isPrerelease,
          notes: sharedNotes,
          files: [],
        };
        map.set(ver, grp);
      }
      if (rel.isLatest) grp.isLatest = true;
      if (rel.createdAt > grp.createdAt) grp.createdAt = rel.createdAt;
      if (!grp.notes && rel.changelog) grp.notes = rel.changelog;
      grp.files.push(rel);
    }

    const groups = Array.from(map.values()).sort(
      (a, b) =>
        Number(b.isLatest) - Number(a.isLatest) ||
        b.createdAt.localeCompare(a.createdAt)
    );

    // Sort files inside each version cleanly: APK before AAB, Standard before Lite
    for (const g of groups) {
      g.files.sort((a, b) => {
        if (a.edition !== b.edition) {
          if (a.edition === "Standard") return -1;
          if (b.edition === "Standard") return 1;
          return a.edition.localeCompare(b.edition);
        }
        if (a.fileFormat === "apk" && b.fileFormat !== "apk") return -1;
        if (b.fileFormat === "apk" && a.fileFormat !== "apk") return 1;
        return a.fileName.localeCompare(b.fileName);
      });
    }

    return groups;
  }, [app, tabReleases, selectedEdition, selectedFormat]);

  function toggleVersionNotes(ver: string) {
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(ver)) next.delete(ver);
      else next.add(ver);
      return next;
    });
  }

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
  const shareableUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/app/${encodeURIComponent(
          app.slug
        )}?os=${encodeURIComponent(activePlatformForPrimary)}`
      : `https://sse-apk.vercel.app/app/${encodeURIComponent(app.slug)}`;

  return (
    <div className="space-y-6">
      {/* Top Action Row */}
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
            onClick={() => setQrOpen(true)}
            className="apk-inset apk-text-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold hover:border-emerald-500 hover:text-emerald-400"
          >
            <QrCode className="h-3.5 w-3.5 text-emerald-400" />
            <span>QR Code</span>
          </button>

          <button
            type="button"
            onClick={() => void shareLink()}
            className="apk-inset apk-text-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold hover:border-emerald-500 hover:text-emerald-400"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </>
            )}
          </button>

          {user?.isAdmin && app.githubSync?.enabled && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleAdminSyncNow()}
              className="apk-inset apk-text-primary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold hover:border-cyan-500 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-cyan-400 ${
                  syncing ? "animate-spin" : ""
                }`}
              />
              <span>{syncing ? "Syncing..." : "Sync GitHub"}</span>
            </button>
          )}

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

      {app.syncError && (
        <div className="apk-card flex items-center gap-2 rounded-2xl border-amber-500/40 px-4 py-3 text-xs font-semibold text-amber-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{app.syncError}</span>
        </div>
      )}

      {/* App Header & Smart Primary Download Box */}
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
                {app.githubSync?.enabled && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-cyan-400">
                    <RefreshCw className="h-3 w-3" />
                    Auto-Fetched Live
                  </span>
                )}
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
                {app.lastSyncedAt && (
                  <span className="apk-text-muted font-mono text-[11px]">
                    · Synced {new Date(app.lastSyncedAt).toLocaleTimeString()}
                  </span>
                )}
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
                  {activeMeta.label}
                  {primaryBuild.edition !== "Standard"
                    ? ` · ${primaryBuild.edition}`
                    : ""}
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

        {/* Full App Markdown Description */}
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

        {/* Dynamic OS Switcher + Edition & Format Sub-Filters */}
        <div className="apk-divider space-y-3 border-t pt-5">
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
                  onClick={() => {
                    setSelectedTab(plat);
                    setSelectedEdition("all");
                    setSelectedFormat("all");
                  }}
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
              onClick={() => {
                setSelectedTab("all");
                setSelectedEdition("all");
                setSelectedFormat("all");
              }}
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

          {/* Edition & File Format Pills (Solves FocusFlow vs FocusFlow Lite & .apk vs .aab cleanly!) */}
          {(availableEditions.length > 1 || availableFormats.length > 1) && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {availableEditions.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="apk-text-muted text-[10px] font-bold uppercase">
                    Edition:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedEdition("all")}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      selectedEdition === "all"
                        ? "border-cyan-500 bg-cyan-500/15 text-cyan-400"
                        : "apk-inset apk-text-muted hover:text-cyan-400"
                    }`}
                  >
                    All Editions
                  </button>
                  {availableEditions.map((ed) => (
                    <button
                      key={ed}
                      type="button"
                      onClick={() => setSelectedEdition(ed)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                        selectedEdition === ed
                          ? "border-cyan-500 bg-cyan-500/15 text-cyan-400"
                          : "apk-inset apk-text-muted hover:text-cyan-400"
                      }`}
                    >
                      {ed}
                    </button>
                  ))}
                </div>
              )}

              {availableFormats.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="apk-text-muted text-[10px] font-bold uppercase">
                    Format:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedFormat("all")}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
                      selectedFormat === "all"
                        ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                        : "apk-inset apk-text-muted hover:text-emerald-400"
                    }`}
                  >
                    All
                  </button>
                  {availableFormats.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setSelectedFormat(fmt)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold ${
                        selectedFormat === fmt
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                          : "apk-inset apk-text-muted hover:text-emerald-400"
                      }`}
                    >
                      {formatExtLabel(fmt)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Install Tip */}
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

      {/* Version-Grouped Releases (Compact Files + Collapsible Shiki Release Notes ONCE per Version!) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="apk-text-primary flex items-center gap-2 text-base font-black">
            {selectedTab === "all" ? (
              <Layers className="h-4.5 w-4.5 text-emerald-400" />
            ) : (
              <PlatformIcon
                platform={selectedTab}
                className="h-4.5 w-4.5 text-emerald-400"
              />
            )}
            Releases ({versionGroups.length} version
            {versionGroups.length === 1 ? "" : "s"})
          </h2>
        </div>

        {versionGroups.length === 0 ? (
          <div className="apk-card apk-text-muted rounded-2xl p-8 text-center text-xs">
            No files match the current OS / Edition / Format filter.
          </div>
        ) : (
          <div className="space-y-4">
            {versionGroups.map((group) => {
              const notesOpen = expandedNotes.has(group.version);
              return (
                <div
                  key={group.version}
                  className="apk-card overflow-hidden rounded-3xl"
                >
                  {/* Version Card Header */}
                  <div className="apk-divider flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="apk-text-primary font-mono text-base font-black">
                        v{group.version}
                      </span>
                      {group.isLatest && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-400">
                          Latest
                        </span>
                      )}
                      {group.isPrerelease && (
                        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-400">
                          Pre-release
                        </span>
                      )}
                      <span className="apk-text-muted font-mono text-[11px]">
                        · {new Date(group.createdAt).toLocaleDateString()} ·{" "}
                        {group.files.length} file
                        {group.files.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    {group.notes && (
                      <button
                        type="button"
                        onClick={() => toggleVersionNotes(group.version)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition ${
                          notesOpen
                            ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
                            : "apk-inset apk-text-secondary hover:border-emerald-500/50 hover:text-emerald-400"
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>
                          {notesOpen ? "Hide Release Notes" : "Release Notes"}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            notesOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {/* Collapsible Shiki Markdown Release Notes (Shown ONCE for this version!) */}
                  {notesOpen && group.notes && (
                    <div className="apk-divider apk-inset border-b px-5 py-4">
                      <MarkdownViewer content={group.notes} />
                    </div>
                  )}

                  {/* Compact File Rows inside this Version */}
                  <div className="apk-divider divide-y">
                    {group.files.map((rel) => {
                      const shaOpen = expandedShaId === rel.id;
                      return (
                        <div key={rel.id} className="space-y-2.5 px-5 py-3.5">
                          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="apk-inset inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold">
                                  <PlatformIcon
                                    platform={rel.platform}
                                    className="h-3 w-3"
                                  />
                                  {PLATFORM_MAP[rel.platform].shortLabel}
                                </span>
                                {rel.edition !== "Standard" && (
                                  <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10px] font-extrabold text-cyan-400">
                                    {rel.edition}
                                  </span>
                                )}
                                <span
                                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                                    rel.fileFormat === "aab"
                                      ? "bg-amber-500/15 text-amber-400"
                                      : "bg-emerald-500/15 text-emerald-400"
                                  }`}
                                >
                                  {formatExtLabel(rel.fileFormat)}
                                </span>
                                <span className="apk-inset apk-text-secondary rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase">
                                  {rel.arch}
                                </span>
                                {rel.fileFormat === "aab" && (
                                  <span className="apk-text-muted text-[10px]">
                                    (Play Store Bundle)
                                  </span>
                                )}
                              </div>

                              <div className="apk-text-muted flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                <span className="apk-text-primary break-all font-semibold">
                                  {rel.fileName}
                                </span>
                                <span>· {rel.fileSize}</span>
                                {rel.minOsVersion && (
                                  <span>· {rel.minOsVersion}</span>
                                )}
                                <span>· {rel.downloadCount} dl</span>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              {rel.sha256 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedShaId((prev) =>
                                      prev === rel.id ? null : rel.id
                                    )
                                  }
                                  title="Inspect & verify SHA-256 checksum"
                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-bold transition ${
                                    shaOpen
                                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
                                      : "apk-inset apk-text-secondary hover:border-emerald-500/50"
                                  }`}
                                >
                                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>SHA-256</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDownload(rel)}
                                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-500"
                              >
                                {user ? (
                                  <Download className="h-3.5 w-3.5" />
                                ) : (
                                  <Lock className="h-3.5 w-3.5" />
                                )}
                                {user ? "Download" : "Sign in"}
                              </button>
                            </div>
                          </div>

                          {shaOpen && rel.sha256 && (
                            <div className="space-y-2 pt-1">
                              <div className="apk-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]">
                                <span className="apk-text-muted inline-flex min-w-0 items-center gap-1.5 font-mono">
                                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                  <span className="truncate">
                                    SHA-256: {rel.sha256}
                                  </span>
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
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* QR Code Modal */}
      <QrDownloadModal
        open={qrOpen}
        title={app.name}
        subtitle={
          primaryBuild
            ? `v${primaryBuild.version} · ${primaryBuild.fileName}`
            : app.tagline
        }
        url={shareableUrl}
        onClose={() => setQrOpen(false)}
      />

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
