"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Ban,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FlaskConical,
  Info,
  Layers,
  Lock,
  Package,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  X,
  XCircle,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { ChecksumVerifier } from "@/components/ChecksumVerifier";
import { DeprecationRulePicker } from "@/components/DeprecationRulePicker";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { PlatformIcon } from "@/components/PlatformIcon";
import { QrDownloadModal } from "@/components/QrDownloadModal";
import {
  PLATFORM_MAP,
  compareVersionsDesc,
  formatExtLabel,
  pickBestReleaseForPlatform,
  versionMatchesDeprecationRule,
} from "@/lib/platforms";
import type { ApkAppDTO, PlatformId, ReleaseBuildDTO } from "@/lib/types";

type MainTab = "details" | "download" | "versions";
type ChannelFilter = "all" | "stable" | "prerelease" | "deprecated";

interface VersionGroup {
  version: string;
  createdAt: string;
  isLatest: boolean;
  isPrerelease: boolean;
  isDeprecated: boolean;
  deprecationReason: string | null;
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
  const queryVersion = (sp.get("version") || "").trim().replace(/^v/i, "");
  const wantAutoDownload = sp.get("autoDownload") === "1";

  const [app, setApp] = useState<ApkAppDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [mutatingDepKey, setMutatingDepKey] = useState<string | null>(null);
  const [showDepManager, setShowDepManager] = useState(false);

  // 3-Tab navigation: Details | Download | Versions
  const [mainTab, setMainTab] = useState<MainTab>(() =>
    queryVersion ? "versions" : "details"
  );

  // Platform-grouped accordion open state in Download tab
  const [openPlatforms, setOpenPlatforms] = useState<Set<PlatformId>>(new Set());
  const [selectedEdition, setSelectedEdition] = useState<string>("all");
  const [latestNotesOpen, setLatestNotesOpen] = useState(false);

  // Multi-APK variant picker popup when primary download has >1 build
  const [variantPickerOpen, setVariantPickerOpen] = useState(false);

  // Versions tab filters & accordion state
  const [selectedChannel, setSelectedChannel] = useState<ChannelFilter>("all");
  const [releaseSearch, setReleaseSearch] = useState("");
  const [openAccordions, setOpenAccordions] = useState<Set<string>>(() =>
    queryVersion ? new Set([queryVersion]) : new Set()
  );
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
      const r = await fetch(
        `/api/apps/${encodeURIComponent(slug)}?includePrereleases=1`,
        { cache: "no-store", credentials: "include" }
      );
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

  const activePlatformForPrimary: PlatformId = useMemo(() => {
    if (!app) return "android";
    if (queryOs && app.availablePlatforms.includes(queryOs)) return queryOs;
    if (osReady && app.availablePlatforms.includes(detectedOs)) return detectedOs;
    return app.availablePlatforms[0] || "android";
  }, [app, queryOs, osReady, detectedOs]);

  // Auto-expand the user's detected OS accordion first in Download tab
  useEffect(() => {
    if (!app) return;
    setOpenPlatforms(new Set([activePlatformForPrimary]));
  }, [app, activePlatformForPrimary]);

  const handleDownload = useCallback(
    (rel: ReleaseBuildDTO) => {
      if (!app) return;
      if (rel.isDeprecated) {
        setBanner({
          msg: rel.deprecationReason
            ? `Download blocked — v${rel.version} (${rel.fileName}) is deprecated: ${rel.deprecationReason}`
            : `Download blocked — v${rel.version} (${rel.fileName}) is deprecated. Please use the latest release instead.`,
          isError: true,
        });
        return;
      }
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
      setVariantPickerOpen(false);
      setBanner({
        msg: `Download started for ${rel.fileName} (v${rel.version}).`,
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
    const best =
      targetRelease ||
      pickBestReleaseForPlatform(app.releases, activePlatformForPrimary);
    if (best) {
      autoTriggeredRef.current = true;
      handleDownload(best);
    }
  }, [
    wantAutoDownload,
    authLoading,
    user,
    app,
    queryReleaseId,
    activePlatformForPrimary,
    handleDownload,
  ]);

  const canManage = Boolean(
    user && app && (user.isAdmin || app.ownerUserId === user.sub)
  );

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

  async function handleSaveDeprecationRules(nextRules: string[]) {
    if (!app || !user?.isAdmin) return;
    setMutatingDepKey("rules-bulk");
    try {
      const res = await fetch("/api/admin/apps", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: app.slug,
          deprecatedVersions: nextRules,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({
          msg: j.error || "Could not update deprecation rules.",
          isError: true,
        });
        return;
      }
      await loadApp();
      setBanner({
        msg:
          nextRules.length > 0
            ? `Updated deprecation rules: ${nextRules.map((r) => "v" + r).join(", ")}`
            : "All version deprecation rules cleared.",
      });
    } catch {
      setBanner({
        msg: "Network error while updating deprecation rules.",
        isError: true,
      });
    } finally {
      setMutatingDepKey(null);
    }
  }

  async function handleToggleDeprecated(opts: {
    type: "version" | "file";
    target: string;
    currentlyDeprecated: boolean;
    label: string;
  }) {
    if (!app || !user?.isAdmin) return;
    const { type, target, currentlyDeprecated, label } = opts;

    let reasonInput: string | null = null;
    if (!currentlyDeprecated) {
      const entered = window.prompt(
        `Mark ${label} as Deprecated?\nUsers will NOT be able to download it.\n\nOptional deprecation reason (leave blank for default):`,
        ""
      );
      if (entered === null) return;
      reasonInput = entered.trim() || null;
    }

    setMutatingDepKey(`${type}:${target}`);
    setBanner(null);
    try {
      const nextVersions = new Set(app.deprecatedVersions || []);
      const nextIds = new Set(app.deprecatedReleaseIds || []);
      const nextReasons: Record<string, string> = {
        ...(app.deprecationReasons || {}),
      };

      if (type === "version") {
        if (currentlyDeprecated) {
          for (const v of Array.from(nextVersions)) {
            if (v.toLowerCase() === target.toLowerCase()) nextVersions.delete(v);
          }
          delete nextReasons[target];
        } else {
          nextVersions.add(target);
          if (reasonInput) nextReasons[target] = reasonInput;
        }
      } else {
        if (currentlyDeprecated) {
          nextIds.delete(target);
          delete nextReasons[target];
        } else {
          nextIds.add(target);
          if (reasonInput) nextReasons[target] = reasonInput;
        }
      }

      const res = await fetch("/api/admin/apps", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: app.slug,
          deprecatedVersions: Array.from(nextVersions),
          deprecatedReleaseIds: Array.from(nextIds),
          deprecationReasons: nextReasons,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setBanner({
          msg: j.error || "Could not update deprecation status.",
          isError: true,
        });
        return;
      }
      await loadApp();
      setBanner({
        msg: currentlyDeprecated
          ? `Restored ${label} — downloads are enabled again.`
          : `Marked ${label} as Deprecated — downloads are now blocked for users.`,
      });
    } catch {
      setBanner({
        msg: "Network error while updating deprecation status.",
        isError: true,
      });
    } finally {
      setMutatingDepKey(null);
    }
  }

  const primaryBuild = useMemo(
    () =>
      app
        ? pickBestReleaseForPlatform(app.releases, activePlatformForPrimary, null)
        : null,
    [app, activePlatformForPrimary]
  );

  // Active builds for the latest version on the active platform (for Multi-APK Variant Picker)
  const primaryLatestVariants = useMemo(() => {
    if (!app || !primaryBuild) return [];
    return app.releases
      .filter(
        (r) =>
          !r.isDeprecated &&
          r.platform === primaryBuild.platform &&
          r.version === primaryBuild.version
      )
      .sort((a, b) => {
        if (a.edition !== b.edition) {
          if (a.edition === "Standard") return -1;
          if (b.edition === "Standard") return 1;
          return a.edition.localeCompare(b.edition);
        }
        if (a.fileFormat === "apk" && b.fileFormat !== "apk") return -1;
        if (b.fileFormat === "apk" && a.fileFormat !== "apk") return 1;
        return a.fileName.localeCompare(b.fileName);
      });
  }, [app, primaryBuild]);

  function handlePrimaryDownloadClick() {
    if (!primaryBuild) return;
    if (primaryLatestVariants.length > 1) {
      setVariantPickerOpen(true);
    } else {
      handleDownload(primaryBuild);
    }
  }

  // All editions across active builds
  const allEditions = useMemo(() => {
    if (!app) return [];
    const list = Array.from(
      new Set(app.releases.map((r) => r.edition).filter(Boolean))
    );
    return list.sort((a, b) =>
      a === "Standard" ? -1 : b === "Standard" ? 1 : a.localeCompare(b)
    );
  }, [app]);

  // Platform-grouped accordions for Download tab — user's current OS is ALWAYS FIRST
  const platformDownloadGroups = useMemo(() => {
    if (!app) return [];
    const latestStable =
      app.releases.find((r) => r.isLatest && !r.isDeprecated) ||
      app.releases.find((r) => !r.isDeprecated) ||
      null;
    const targetVersion = latestStable?.version || null;

    const byPlatform = new Map<PlatformId, ReleaseBuildDTO[]>();
    for (const rel of app.releases) {
      if (rel.isDeprecated) continue;
      if (selectedEdition !== "all" && rel.edition !== selectedEdition) continue;
      // Prefer files matching the latest version; if a platform only has an older build, still show its newest build
      const list = byPlatform.get(rel.platform) || [];
      list.push(rel);
      byPlatform.set(rel.platform, list);
    }

    const entries = Array.from(byPlatform.entries()).map(([platform, list]) => {
      const latestForPlatform = list.filter((r) =>
        targetVersion ? r.version === targetVersion : r.isLatest
      );
      const files = (
        latestForPlatform.length > 0
          ? latestForPlatform
          : (() => {
              const sorted = [...list].sort((a, b) => {
                const tc = b.createdAt.localeCompare(a.createdAt);
                return tc !== 0 ? tc : compareVersionsDesc(a.version, b.version);
              });
              const topVer = sorted[0]?.version;
              return sorted.filter((r) => r.version === topVer);
            })()
      ).sort((a, b) => {
        if (a.edition !== b.edition) {
          if (a.edition === "Standard") return -1;
          if (b.edition === "Standard") return 1;
          return a.edition.localeCompare(b.edition);
        }
        return a.fileName.localeCompare(b.fileName);
      });

      return {
        platform,
        isCurrentDevice: osReady && platform === detectedOs,
        version: files[0]?.version || targetVersion || "1.0.0",
        files,
      };
    });

    const defaultOrder: PlatformId[] = [
      "android",
      "windows",
      "macos",
      "linux",
      "ios",
      "other",
    ];
    entries.sort((a, b) => {
      if (a.isCurrentDevice !== b.isCurrentDevice) {
        return a.isCurrentDevice ? -1 : 1;
      }
      if (a.platform === activePlatformForPrimary && b.platform !== activePlatformForPrimary) {
        return -1;
      }
      if (b.platform === activePlatformForPrimary && a.platform !== activePlatformForPrimary) {
        return 1;
      }
      return defaultOrder.indexOf(a.platform) - defaultOrder.indexOf(b.platform);
    });

    return entries;
  }, [app, selectedEdition, osReady, detectedOs, activePlatformForPrimary]);

  // All version groups for Versions tab
  const allVersionGroups = useMemo<VersionGroup[]>(() => {
    if (!app) return [];
    const map = new Map<string, VersionGroup>();
    for (const rel of app.releases) {
      const ver = rel.version || "1.0.0";
      let grp = map.get(ver);
      if (!grp) {
        const sharedNotes = app.releaseNotes?.[ver] || rel.changelog || "";
        grp = {
          version: ver,
          createdAt: rel.createdAt,
          isLatest: false,
          isPrerelease: rel.isPrerelease,
          isDeprecated: false,
          deprecationReason:
            app.deprecationReasons?.[ver] || rel.deprecationReason || null,
          notes: sharedNotes,
          files: [],
        };
        map.set(ver, grp);
      }
      if (rel.isLatest) grp.isLatest = true;
      if (rel.isPrerelease) grp.isPrerelease = true;
      if (rel.createdAt > grp.createdAt) grp.createdAt = rel.createdAt;
      if (!grp.notes && rel.changelog) grp.notes = rel.changelog;
      if (!grp.deprecationReason && rel.deprecationReason) {
        grp.deprecationReason = rel.deprecationReason;
      }
      grp.files.push(rel);
    }

    const groups = Array.from(map.values()).map((g) => {
      const allFilesDeprecated =
        g.files.length > 0 && g.files.every((f) => f.isDeprecated);
      const versionMarkedDeprecated = (app.deprecatedVersions || []).some(
        (rule) => versionMatchesDeprecationRule(g.version, rule)
      );
      const isDeprecated = allFilesDeprecated || versionMarkedDeprecated;
      return {
        ...g,
        isDeprecated,
        isLatest: g.isLatest && !isDeprecated && !g.isPrerelease,
      };
    });

    groups.sort((a, b) => {
      if (a.isLatest !== b.isLatest) return a.isLatest ? -1 : 1;
      const timeCmp = b.createdAt.localeCompare(a.createdAt);
      if (timeCmp !== 0) return timeCmp;
      return compareVersionsDesc(a.version, b.version);
    });

    for (const g of groups) {
      g.files.sort((a, b) => {
        if (a.isDeprecated !== b.isDeprecated) return a.isDeprecated ? 1 : -1;
        if (a.platform === activePlatformForPrimary && b.platform !== activePlatformForPrimary) {
          return -1;
        }
        if (b.platform === activePlatformForPrimary && a.platform !== activePlatformForPrimary) {
          return 1;
        }
        return a.fileName.localeCompare(b.fileName);
      });
    }

    return groups;
  }, [app, activePlatformForPrimary]);

  const latestGroup = useMemo(
    () => allVersionGroups.find((g) => g.isLatest) || allVersionGroups[0] || null,
    [allVersionGroups]
  );

  const channelCounts = useMemo(() => {
    let stable = 0;
    let prerelease = 0;
    let deprecated = 0;
    for (const g of allVersionGroups) {
      if (g.isDeprecated) deprecated += 1;
      else if (g.isPrerelease) prerelease += 1;
      else stable += 1;
    }
    return {
      all: allVersionGroups.length,
      stable,
      prerelease,
      deprecated,
    };
  }, [allVersionGroups]);

  const visibleVersionGroups = useMemo(() => {
    const q = releaseSearch.trim().toLowerCase();
    return allVersionGroups.filter((g) => {
      if (selectedChannel === "stable" && (g.isPrerelease || g.isDeprecated)) {
        return false;
      }
      if (selectedChannel === "prerelease" && !g.isPrerelease) return false;
      if (selectedChannel === "deprecated" && !g.isDeprecated) return false;
      if (q) {
        const matchVer = g.version.toLowerCase().includes(q);
        const matchFile = g.files.some(
          (f) =>
            f.fileName.toLowerCase().includes(q) ||
            f.edition.toLowerCase().includes(q) ||
            f.platform.toLowerCase().includes(q) ||
            f.fileFormat.toLowerCase().includes(q)
        );
        if (!matchVer && !matchFile) return false;
      }
      return true;
    });
  }, [allVersionGroups, selectedChannel, releaseSearch]);

  function togglePlatformAccordion(plat: PlatformId) {
    setOpenPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(plat)) next.delete(plat);
      else next.add(plat);
      return next;
    });
  }

  function toggleAccordion(version: string) {
    setOpenAccordions((prev) => {
      const next = new Set(prev);
      if (next.has(version)) next.delete(version);
      else next.add(version);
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

  async function shareLink(version?: string) {
    if (typeof window === "undefined") return;
    const qs = new URLSearchParams({ os: activePlatformForPrimary });
    if (version) qs.set("version", version);
    const url = `${window.location.origin}/app/${encodeURIComponent(
      slug
    )}?${qs.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1600);
    } catch {
      /* ignore */
    }
  }

  function renderFileRow(rel: ReleaseBuildDTO) {
    const shaOpen = expandedShaId === rel.id;
    const isFileDep = rel.isDeprecated;
    const isToggling = mutatingDepKey === `file:${rel.id}`;

    return (
      <div
        key={rel.id}
        className={`space-y-2.5 px-4 py-3.5 transition sm:px-5 ${
          isFileDep ? "opacity-80" : "apk-row"
        }`}
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="apk-inset apk-text-primary inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold">
                <span style={{ color: PLATFORM_MAP[rel.platform].accent }}>
                  <PlatformIcon platform={rel.platform} className="h-3 w-3" />
                </span>
                {PLATFORM_MAP[rel.platform].shortLabel}
              </span>

              {rel.edition !== "Standard" && (
                <span className="apk-badge-edition rounded-md px-2 py-0.5 text-[10px] font-extrabold">
                  {rel.edition}
                </span>
              )}

              <span
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold ${
                  rel.fileFormat === "aab"
                    ? "apk-badge-prerelease"
                    : "apk-badge-latest"
                }`}
              >
                {formatExtLabel(rel.fileFormat)}
              </span>

              <span className="apk-badge-previous rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase">
                {rel.arch}
              </span>

              {isFileDep && (
                <span className="apk-badge-deprecated inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold">
                  <Ban className="h-2.5 w-2.5" />
                  Deprecated
                </span>
              )}
            </div>

            <div className="apk-text-muted flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span
                className={`break-all font-semibold ${
                  isFileDep
                    ? "apk-text-muted line-through"
                    : "apk-text-primary"
                }`}
              >
                {rel.fileName}
              </span>
              <span>· {rel.fileSize}</span>
              {rel.minOsVersion && <span>· {rel.minOsVersion}</span>}
              <span>· {rel.downloadCount} dl</span>
            </div>

            {isFileDep && rel.deprecationReason && (
              <div className="apk-accent-rose flex items-center gap-1.5 text-[11px] font-semibold">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                <span>{rel.deprecationReason}</span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {user?.isAdmin && (
              <button
                type="button"
                disabled={isToggling}
                onClick={() =>
                  void handleToggleDeprecated({
                    type: "file",
                    target: rel.id,
                    currentlyDeprecated: isFileDep,
                    label: rel.fileName,
                  })
                }
                className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-bold transition disabled:opacity-50 ${
                  isFileDep ? "apk-badge-latest" : "apk-btn-danger"
                }`}
              >
                {isFileDep ? (
                  <>
                    <RotateCcw className="h-3 w-3" />
                    <span>Restore</span>
                  </>
                ) : (
                  <>
                    <Ban className="h-3 w-3" />
                    <span>Deprecate</span>
                  </>
                )}
              </button>
            )}

            {rel.sha256 && (
              <button
                type="button"
                onClick={() =>
                  setExpandedShaId((prev) =>
                    prev === rel.id ? null : rel.id
                  )
                }
                className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-bold transition ${
                  shaOpen ? "apk-pill-active" : "apk-btn-secondary"
                }`}
              >
                <ShieldCheck className="apk-accent-emerald h-3.5 w-3.5" />
                <span>SHA-256</span>
              </button>
            )}

            {isFileDep ? (
              <button
                type="button"
                disabled
                className="apk-btn-disabled inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>Deprecated</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleDownload(rel)}
                className="apk-btn-primary inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
              >
                {user ? (
                  <Download className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                {user ? "Download" : "Sign in"}
              </button>
            )}
          </div>
        </div>

        {shaOpen && rel.sha256 && (
          <div className="space-y-2 pt-1">
            <div className="apk-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]">
              <span className="apk-text-muted inline-flex min-w-0 items-center gap-1.5 font-mono">
                <ShieldCheck className="apk-accent-emerald h-3.5 w-3.5 shrink-0" />
                <span className="truncate">SHA-256: {rel.sha256}</span>
              </span>
              <button
                type="button"
                onClick={() => void copySha(rel.sha256!)}
                className="apk-accent-emerald inline-flex shrink-0 cursor-pointer items-center gap-1 font-bold"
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
        <AlertTriangle className="apk-accent-amber mx-auto h-9 w-9" />
        <h1 className="apk-text-primary text-lg font-black">App Not Found</h1>
        <Link
          href="/"
          className="apk-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to SSE APK
        </Link>
      </div>
    );
  }

  const activeMeta = PLATFORM_MAP[activePlatformForPrimary];
  const orgSlug = app.organizationSlug || "sse-developers-labs";
  const devName = app.developerName || "SSE Developers Labs";
  const shareableUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/app/${encodeURIComponent(
          app.slug
        )}?os=${encodeURIComponent(activePlatformForPrimary)}`
      : `https://sse-stores.vercel.app/app/${encodeURIComponent(app.slug)}`;

  return (
    <div className="space-y-6">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="apk-link inline-flex items-center gap-1.5 text-xs font-bold"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All SSE APK Downloads
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
          >
            <QrCode className="apk-accent-emerald h-3.5 w-3.5" />
            <span>QR Code</span>
          </button>

          <button
            type="button"
            onClick={() => void shareLink()}
            className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
          >
            {copiedLink ? (
              <>
                <Check className="apk-accent-emerald h-3.5 w-3.5" />
                <span className="apk-accent-emerald">Copied</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </>
            )}
          </button>

          {canManage && app.githubSync?.enabled && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleAdminSyncNow()}
              className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50"
            >
              <RefreshCw
                className={`apk-accent-cyan h-3.5 w-3.5 ${
                  syncing ? "animate-spin" : ""
                }`}
              />
              <span>{syncing ? "Syncing..." : "Sync GitHub"}</span>
            </button>
          )}

          {canManage && (
            <Link
              href={`/app/${encodeURIComponent(app.slug)}/edit`}
              className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
            >
              <Edit3 className="apk-accent-sky h-3.5 w-3.5" />
              Edit App
            </Link>
          )}
        </div>
      </div>

      {/* Pending / Rejected Approval Status Banner */}
      {app.approvalStatus !== "approved" && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-bold ${
            app.approvalStatus === "rejected"
              ? "apk-badge-deprecated"
              : "apk-badge-prerelease"
          }`}
        >
          {app.approvalStatus === "rejected" ? (
            <XCircle className="h-4 w-4 shrink-0" />
          ) : (
            <Clock className="h-4 w-4 shrink-0" />
          )}
          <span>
            {app.approvalStatus === "rejected"
              ? `This app was rejected by SSE Admins.${
                  app.approvalNote ? ` Note: ${app.approvalNote}` : ""
                }`
              : "This app is pending SSE Admin approval and is only visible to you and admins."}
          </span>
        </div>
      )}

      {banner && (
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs font-bold ${
            banner.isError ? "apk-badge-deprecated" : "apk-badge-latest"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.isError ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{banner.msg}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="cursor-pointer opacity-75 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {app.syncError && (
        <div className="apk-badge-prerelease flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{app.syncError}</span>
        </div>
      )}

      {/* App Hero Header + Smart Primary Download Box */}
      <section className="apk-hero space-y-5 rounded-3xl p-6 sm:p-8">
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
                <span className="apk-badge-latest rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                  {app.category}
                </span>
                {app.githubSync?.enabled && (
                  <span className="apk-badge-live inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                    <RefreshCw className="h-3 w-3" />
                    Auto-Fetched Live
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Link
                  href={`/org/${encodeURIComponent(orgSlug)}`}
                  className="apk-accent-emerald inline-flex items-center gap-1.5 font-extrabold hover:underline"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  {devName}
                </Link>
                <span className="apk-text-muted">·</span>
                <span className="apk-text-muted font-mono font-semibold">
                  {app.totalDownloads} downloads
                </span>
              </div>

              {app.tagline && (
                <p className="apk-text-secondary max-w-2xl text-xs font-semibold sm:text-sm">
                  {app.tagline}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                {app.websiteUrl && (
                  <a
                    href={app.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="apk-link inline-flex items-center gap-1 font-bold"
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
                    className="apk-text-secondary inline-flex items-center gap-1 font-bold hover:underline"
                  >
                    GitHub
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {primaryBuild ? (
            <div className="apk-card-elevated flex w-full flex-col gap-2.5 rounded-2xl p-4 lg:w-80 lg:shrink-0">
              <div className="flex items-center justify-between text-[11px]">
                <span className="apk-text-primary inline-flex items-center gap-1.5 font-extrabold">
                  <span style={{ color: activeMeta.accent }}>
                    <PlatformIcon
                      platform={activePlatformForPrimary}
                      className="h-3.5 w-3.5"
                    />
                  </span>
                  {activeMeta.label}
                </span>
                <span className="apk-badge-latest rounded-md px-1.5 py-0.5 font-mono text-[10px] font-extrabold">
                  {primaryBuild.isLatest
                    ? "Latest"
                    : primaryBuild.isPrerelease
                      ? "Pre"
                      : "Build"}{" "}
                  · v{primaryBuild.version}
                </span>
              </div>

              <button
                type="button"
                onClick={handlePrimaryDownloadClick}
                className="apk-btn-primary inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-extrabold"
              >
                {user ? (
                  <Download className="h-4 w-4" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                {primaryLatestVariants.length > 1
                  ? `Download v${primaryBuild.version} (${primaryLatestVariants.length} builds)`
                  : user
                    ? `Download for ${activeMeta.shortLabel} (${formatExtLabel(
                        primaryBuild.fileFormat
                      )})`
                    : `Sign in to Download (${formatExtLabel(
                        primaryBuild.fileFormat
                      )})`}
                {primaryLatestVariants.length > 1 && (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              <div className="apk-text-muted flex items-center justify-between gap-2 font-mono text-[10px]">
                <span className="truncate">
                  {primaryLatestVariants.length > 1
                    ? primaryLatestVariants
                        .map((v) => v.edition || v.fileName)
                        .join(" · ")
                    : primaryBuild.fileName}
                </span>
                <span className="shrink-0 font-bold">
                  {primaryBuild.fileSize}
                </span>
              </div>
            </div>
          ) : (
            <div className="apk-badge-deprecated flex w-full flex-col gap-1.5 rounded-2xl p-4 text-xs lg:w-80 lg:shrink-0">
              <div className="flex items-center gap-1.5 font-extrabold">
                <Ban className="h-4 w-4" />
                No Active Downloadable Build
              </div>
              <p className="text-[11px] opacity-90">
                All builds for {activeMeta.label} are currently deprecated or
                unavailable.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 3-Tab Segmented Bar: Details | Download | Versions */}
      <div className="apk-card grid grid-cols-3 gap-1.5 rounded-2xl p-1.5">
        {(
          [
            { id: "details", label: "Details", icon: Info },
            { id: "download", label: "Download", icon: Download },
            {
              id: "versions",
              label: `Versions (${allVersionGroups.length})`,
              shortLabel: "Versions",
              icon: Archive,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mainTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMainTab(tab.id)}
              className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-extrabold transition ${
                active ? "apk-btn-primary" : "apk-text-secondary hover:bg-emerald-500/10"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">
                {"shortLabel" in tab ? tab.shortLabel : tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: DETAILS                                                    */}
      {/* ================================================================= */}
      {mainTab === "details" && (
        <div className="space-y-5">
          {/* Screenshots Gallery */}
          {app.screenshots && app.screenshots.length > 0 && (
            <section className="apk-card space-y-3 rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="apk-text-primary text-sm font-black">
                  App Screenshots
                </h2>
                <span className="apk-text-muted text-[11px] font-semibold">
                  {app.screenshots.length} photo
                  {app.screenshots.length === 1 ? "" : "s"} · Tap to expand
                </span>
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {app.screenshots.map((url, idx) => (
                  <button
                    key={`${idx}-${url.slice(0, 32)}`}
                    type="button"
                    onClick={() => setLightboxImg(url)}
                    className="apk-inset h-48 shrink-0 cursor-pointer overflow-hidden rounded-2xl transition hover:border-emerald-500"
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
            </section>
          )}

          {/* What's New Card */}
          {app.whatsNew && (
            <section className="apk-card space-y-3 rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="apk-text-primary inline-flex items-center gap-2 text-sm font-black">
                  <Sparkles className="apk-accent-emerald h-4 w-4" />
                  What&apos;s New
                </h2>
                {latestGroup && (
                  <span className="apk-badge-latest rounded-full px-2.5 py-0.5 font-mono text-[10px] font-extrabold">
                    v{latestGroup.version}
                  </span>
                )}
              </div>
              <MarkdownViewer content={app.whatsNew} />
            </section>
          )}

          {/* About / Full Description */}
          {app.description && (
            <section className="apk-card space-y-3 rounded-3xl p-5 sm:p-6">
              <h2 className="apk-text-primary inline-flex items-center gap-2 text-sm font-black">
                <FileText className="apk-accent-emerald h-4 w-4" />
                About {app.name}
              </h2>
              <MarkdownViewer content={app.description} />
            </section>
          )}

          {/* App Information Metadata Grid */}
          <section className="apk-card space-y-4 rounded-3xl p-5 sm:p-6">
            <h2 className="apk-text-primary text-sm font-black">
              App Information
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="apk-inset rounded-2xl p-3.5">
                <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                  <Building2 className="h-3.5 w-3.5" />
                  Developer Organization
                </div>
                <Link
                  href={`/org/${encodeURIComponent(orgSlug)}`}
                  className="apk-accent-emerald mt-1 inline-flex items-center gap-1 text-xs font-extrabold hover:underline"
                >
                  {devName}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              {app.packageName && (
                <div className="apk-inset rounded-2xl p-3.5">
                  <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                    <Package className="h-3.5 w-3.5" />
                    Android Package ID
                  </div>
                  <div className="apk-text-primary mt-1 break-all font-mono text-xs font-bold">
                    {app.packageName}
                  </div>
                </div>
              )}

              {app.minAndroidVersion && (
                <div className="apk-inset rounded-2xl p-3.5">
                  <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                    <Smartphone className="h-3.5 w-3.5" />
                    Min Android Version
                  </div>
                  <div className="apk-text-primary mt-1 text-xs font-bold">
                    {app.minAndroidVersion}
                  </div>
                </div>
              )}

              <div className="apk-inset rounded-2xl p-3.5">
                <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                  <Calendar className="h-3.5 w-3.5" />
                  Initial Release
                </div>
                <div className="apk-text-primary mt-1 text-xs font-bold">
                  {app.releasedAt || app.createdAt.slice(0, 10)}
                </div>
              </div>

              <div className="apk-inset rounded-2xl p-3.5">
                <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Content Rating
                </div>
                <div className="apk-text-primary mt-1 text-xs font-bold">
                  {app.contentRating || "Everyone"}
                </div>
              </div>

              <div className="apk-inset rounded-2xl p-3.5">
                <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                  <Layers className="h-3.5 w-3.5" />
                  Total Releases
                </div>
                <div className="apk-text-primary mt-1 text-xs font-bold">
                  {allVersionGroups.length} versions · {app.releases.length} files
                </div>
              </div>
            </div>

            {app.tags && app.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Tag className="apk-text-muted h-3.5 w-3.5" />
                {app.tags.map((t) => (
                  <span
                    key={t}
                    className="apk-inset apk-text-secondary rounded-full px-2.5 py-1 text-[11px] font-bold"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: DOWNLOAD (Platform-Grouped Accordions, Current OS First!)  */}
      {/* ================================================================= */}
      {mainTab === "download" && (
        <div className="space-y-4">
          {/* Edition Filter Strip */}
          {allEditions.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="apk-text-muted text-[11px] font-bold uppercase">
                Edition:
              </span>
              <button
                type="button"
                onClick={() => setSelectedEdition("all")}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  selectedEdition === "all" ? "apk-pill-active" : "apk-pill"
                }`}
              >
                All Editions
              </button>
              {allEditions.map((ed) => (
                <button
                  key={ed}
                  type="button"
                  onClick={() => setSelectedEdition(ed)}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    selectedEdition === ed ? "apk-pill-cyan-active" : "apk-pill"
                  }`}
                >
                  {ed}
                </button>
              ))}
            </div>
          )}

          {/* Platform Accordions — Current Device OS is placed FIRST & expanded */}
          {platformDownloadGroups.length === 0 ? (
            <div className="apk-card rounded-3xl p-8 text-center">
              <Ban className="apk-text-muted mx-auto h-8 w-8" />
              <p className="apk-text-secondary mt-2 text-xs font-bold">
                No active downloadable builds match this filter.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {platformDownloadGroups.map((group) => {
                const meta = PLATFORM_MAP[group.platform];
                const isOpen = openPlatforms.has(group.platform);

                return (
                  <div
                    key={group.platform}
                    className="apk-card overflow-hidden rounded-3xl"
                  >
                    <button
                      type="button"
                      onClick={() => togglePlatformAccordion(group.platform)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-emerald-500/5"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                        <span
                          className="apk-inset inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ color: meta.accent }}
                        >
                          <PlatformIcon
                            platform={group.platform}
                            className="h-4.5 w-4.5"
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="apk-text-primary text-sm font-black">
                              {meta.label}
                            </span>
                            {group.isCurrentDevice && (
                              <span className="apk-badge-latest rounded-full px-2 py-0.5 text-[10px] font-extrabold">
                                Your Device
                              </span>
                            )}
                            <span className="apk-inset apk-text-secondary rounded-md px-2 py-0.5 font-mono text-[10px] font-bold">
                              v{group.version}
                            </span>
                          </div>
                          <div className="apk-text-muted mt-0.5 text-[11px]">
                            {group.files.length} downloadable file
                            {group.files.length === 1 ? "" : "s"}
                          </div>
                        </div>
                      </div>

                      <ChevronDown
                        className={`apk-text-muted h-4.5 w-4.5 shrink-0 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="apk-divider divide-y border-t">
                        {group.files.map((rel) => renderFileRow(rel))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Latest Release Notes */}
          {latestGroup?.notes && (
            <div className="apk-card overflow-hidden rounded-3xl">
              <button
                type="button"
                onClick={() => setLatestNotesOpen((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 px-5 py-3.5 text-left text-xs font-extrabold"
              >
                <span className="apk-text-primary inline-flex items-center gap-2">
                  <FileText className="apk-accent-emerald h-4 w-4" />
                  Release Notes for v{latestGroup.version}
                </span>
                <ChevronDown
                  className={`apk-text-muted h-4 w-4 transition-transform ${
                    latestNotesOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {latestNotesOpen && (
                <div className="apk-divider border-t px-5 py-4">
                  <MarkdownViewer content={latestGroup.notes} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: VERSIONS (Channel Filter + Search + Older Accordions)      */}
      {/* ================================================================= */}
      {mainTab === "versions" && (
        <div className="space-y-4">
          {/* Admin Deprecation Rules Manager */}
          {user?.isAdmin && (
            <div className="apk-card rounded-3xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <Ban className="apk-accent-rose h-4 w-4" />
                  <span className="apk-text-primary">
                    Admin Deprecation Rules ({app.deprecatedVersions.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDepManager((v) => !v)}
                  className="apk-btn-secondary cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-bold"
                >
                  {showDepManager ? "Close Rules" : "Manage Rules"}
                </button>
              </div>
              {showDepManager && (
                <div className="apk-divider mt-3 border-t pt-3">
                  <DeprecationRulePicker
                    selectedRules={app.deprecatedVersions}
                    availableVersions={allVersionGroups.map((g) => g.version)}
                    onChange={(next) => void handleSaveDeprecationRules(next)}
                    disabled={mutatingDepKey === "rules-bulk"}
                    compact
                  />
                </div>
              )}
            </div>
          )}

          {/* Channel Filters + Search */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${channelCounts.all})` },
                  { id: "stable", label: `Stable (${channelCounts.stable})` },
                  {
                    id: "prerelease",
                    label: `Pre-release (${channelCounts.prerelease})`,
                  },
                  {
                    id: "deprecated",
                    label: `Deprecated (${channelCounts.deprecated})`,
                  },
                ] as const
              ).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChannel(ch.id)}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    selectedChannel === ch.id ? "apk-pill-active" : "apk-pill"
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="apk-text-muted pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5" />
                <input
                  value={releaseSearch}
                  onChange={(e) => setReleaseSearch(e.target.value)}
                  placeholder="Search versions or files..."
                  className="apk-input w-full rounded-xl py-2 pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setOpenAccordions((prev) =>
                    prev.size === visibleVersionGroups.length
                      ? new Set()
                      : new Set(visibleVersionGroups.map((g) => g.version))
                  )
                }
                className="apk-btn-secondary shrink-0 cursor-pointer rounded-xl px-3 py-2 text-[11px] font-bold"
              >
                {openAccordions.size === visibleVersionGroups.length &&
                visibleVersionGroups.length > 0
                  ? "Collapse"
                  : "Expand All"}
              </button>
            </div>
          </div>

          {visibleVersionGroups.length === 0 ? (
            <div className="apk-card rounded-3xl p-8 text-center">
              <p className="apk-text-secondary text-xs font-bold">
                No versions match your filter.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleVersionGroups.map((grp) => {
                const isOpen = openAccordions.has(grp.version);
                const isTogglingVer =
                  mutatingDepKey === `version:${grp.version}`;

                return (
                  <div
                    key={grp.version}
                    className="apk-card overflow-hidden rounded-3xl"
                  >
                    <button
                      type="button"
                      onClick={() => toggleAccordion(grp.version)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition hover:bg-emerald-500/5"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="apk-text-primary font-mono text-sm font-black">
                          v{grp.version}
                        </span>
                        {grp.isLatest && (
                          <span className="apk-badge-latest rounded-md px-2 py-0.5 text-[10px] font-extrabold">
                            Latest
                          </span>
                        )}
                        {!grp.isLatest && !grp.isPrerelease && !grp.isDeprecated && (
                          <span className="apk-badge-previous rounded-md px-2 py-0.5 text-[10px] font-bold">
                            Stable
                          </span>
                        )}
                        {grp.isPrerelease && !grp.isDeprecated && (
                          <span className="apk-badge-prerelease inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold">
                            <FlaskConical className="h-2.5 w-2.5" />
                            Pre-release
                          </span>
                        )}
                        {grp.isDeprecated && (
                          <span className="apk-badge-deprecated inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold">
                            <Ban className="h-2.5 w-2.5" />
                            Deprecated
                          </span>
                        )}
                        <span className="apk-text-muted text-[11px]">
                          · {grp.files.length} file
                          {grp.files.length === 1 ? "" : "s"} ·{" "}
                          {new Date(grp.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <ChevronDown
                        className={`apk-text-muted h-4 w-4 shrink-0 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="apk-divider border-t">
                        {user?.isAdmin && (
                          <div className="apk-inset flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-[11px]">
                            <span className="apk-text-muted font-semibold">
                              Version controls for v{grp.version}
                            </span>
                            <button
                              type="button"
                              disabled={isTogglingVer}
                              onClick={() =>
                                void handleToggleDeprecated({
                                  type: "version",
                                  target: grp.version,
                                  currentlyDeprecated: grp.isDeprecated,
                                  label: `v${grp.version}`,
                                })
                              }
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                                grp.isDeprecated
                                  ? "apk-badge-latest"
                                  : "apk-btn-danger"
                              }`}
                            >
                              {grp.isDeprecated ? (
                                <>
                                  <RotateCcw className="h-3 w-3" />
                                  Restore v{grp.version}
                                </>
                              ) : (
                                <>
                                  <Ban className="h-3 w-3" />
                                  Deprecate v{grp.version}
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        {grp.notes && (
                          <div className="apk-divider border-b px-5 py-4">
                            <MarkdownViewer content={grp.notes} />
                          </div>
                        )}

                        <div className="apk-divider divide-y">
                          {grp.files.map((rel) => renderFileRow(rel))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Multi-APK Variant Picker Modal */}
      {variantPickerOpen && primaryBuild && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setVariantPickerOpen(false)}
        >
          <div
            className="apk-card-solid w-full max-w-md space-y-4 rounded-3xl p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="apk-text-primary text-base font-black">
                  Choose Build to Download
                </h3>
                <p className="apk-text-secondary mt-0.5 text-xs">
                  {app.name} v{primaryBuild.version} has{" "}
                  {primaryLatestVariants.length} builds for {activeMeta.label}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantPickerOpen(false)}
                className="apk-icon-btn inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {primaryLatestVariants.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => handleDownload(rel)}
                  className="apk-inset flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl p-3.5 text-left transition hover:border-emerald-500"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="apk-badge-edition rounded-md px-2 py-0.5 text-[10px] font-extrabold">
                        {rel.edition || "Standard"}
                      </span>
                      <span className="apk-badge-latest rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold">
                        {formatExtLabel(rel.fileFormat)}
                      </span>
                      <span className="apk-badge-previous rounded-md px-1.5 py-0.5 font-mono text-[10px] uppercase">
                        {rel.arch}
                      </span>
                    </div>
                    <div className="apk-text-primary truncate font-mono text-xs font-bold">
                      {rel.fileName}
                    </div>
                    <div className="apk-text-muted font-mono text-[10px]">
                      {rel.fileSize} · {rel.downloadCount} downloads
                    </div>
                  </div>

                  <span className="apk-btn-primary inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold">
                    <Download className="h-3.5 w-3.5" />
                    Get
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            className="apk-icon-btn absolute right-4 top-4 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImg}
            alt="Screenshot preview"
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain"
          />
        </div>
      )}

      {/* QR Code Modal */}
      {qrOpen && (
        <QrDownloadModal
          open={qrOpen}
          onClose={() => setQrOpen(false)}
          title={app.name}
          subtitle={activeMeta.label}
          url={shareableUrl}
        />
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
