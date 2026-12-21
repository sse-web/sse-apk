"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FlaskConical,
  Info,
  Layers,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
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
import type { ApkAppDTO, FileFormat, PlatformId, ReleaseBuildDTO } from "@/lib/types";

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

  const [selectedTab, setSelectedTab] = useState<PlatformId | "all">("android");
  const [selectedChannel, setSelectedChannel] = useState<ChannelFilter>("all");
  const [selectedEdition, setSelectedEdition] = useState<string>("all");
  const [selectedFormat, setSelectedFormat] = useState<FileFormat | "all">("all");
  const [releaseSearch, setReleaseSearch] = useState("");

  // Latest release notes toggle
  const [latestNotesOpen, setLatestNotesOpen] = useState(false);
  // Older versions accordion open state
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
        { cache: "no-store" }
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

  /** Admin combobox/checkbox bulk save for deprecation rules (e.g. v1.x, v1.1.x, exact versions) */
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

  /** Admin 1-click Deprecate / Restore for an entire version or single APK file */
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
      if (entered === null) return; // cancelled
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

  // Filter releases by OS tab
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

  // Build ALL version groups for the current OS / Edition / Format (before channel filter) so channel counts stay accurate
  const allVersionGroups = useMemo<VersionGroup[]>(() => {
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
        // Strictly enforce: a deprecated or prerelease version is NEVER latest
        isLatest: g.isLatest && !isDeprecated && !g.isPrerelease,
      };
    });

    groups.sort((a, b) => {
      if (a.isLatest !== b.isLatest) return a.isLatest ? -1 : 1;
      const timeCmp = b.createdAt.localeCompare(a.createdAt);
      if (timeCmp !== 0) return timeCmp;
      return compareVersionsDesc(a.version, b.version);
    });

    // Sort files inside each version cleanly: non-deprecated first, Standard before Lite, APK before AAB
    for (const g of groups) {
      g.files.sort((a, b) => {
        if (a.isDeprecated !== b.isDeprecated) return a.isDeprecated ? 1 : -1;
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

  // Apply channel filter & release search
  const visibleGroups = useMemo(() => {
    const q = releaseSearch.trim().toLowerCase();
    return allVersionGroups.filter((g) => {
      if (selectedChannel === "stable" && (g.isPrerelease || g.isDeprecated)) {
        return false;
      }
      if (selectedChannel === "prerelease" && !g.isPrerelease) {
        return false;
      }
      if (selectedChannel === "deprecated" && !g.isDeprecated) {
        return false;
      }
      if (q) {
        const matchVer = g.version.toLowerCase().includes(q);
        const matchFile = g.files.some(
          (f) =>
            f.fileName.toLowerCase().includes(q) ||
            f.edition.toLowerCase().includes(q) ||
            f.fileFormat.toLowerCase().includes(q)
        );
        if (!matchVer && !matchFile) return false;
      }
      return true;
    });
  }, [allVersionGroups, selectedChannel, releaseSearch]);

  // Split strictly into: Single Latest Release (Current Type) vs. Older / Other Releases (Accordion Type)
  const latestGroup = useMemo(
    () => visibleGroups.find((g) => g.isLatest) || null,
    [visibleGroups]
  );

  const olderGroups = useMemo(
    () => visibleGroups.filter((g) => !g.isLatest),
    [visibleGroups]
  );

  function toggleAccordion(version: string) {
    setOpenAccordions((prev) => {
      const next = new Set(prev);
      if (next.has(version)) next.delete(version);
      else next.add(version);
      return next;
    });
  }

  function expandAllOlder() {
    setOpenAccordions(new Set(olderGroups.map((g) => g.version)));
  }

  function collapseAllOlder() {
    setOpenAccordions(new Set());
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
        className={`space-y-2.5 px-5 py-3.5 transition ${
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

              {rel.fileFormat === "aab" && (
                <span className="apk-text-muted text-[10px] font-medium">
                  Play Store Bundle
                </span>
              )}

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
                title={
                  isFileDep
                    ? "Restore this build so users can download it"
                    : "Mark this APK/build as deprecated (blocks user downloads)"
                }
                className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-bold transition disabled:opacity-50 ${
                  isFileDep
                    ? "apk-badge-latest"
                    : "apk-btn-danger"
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
                title="Inspect & verify SHA-256 checksum"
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
                title="Deprecated versions cannot be downloaded"
                className="apk-btn-disabled inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>Deprecated · Blocked</span>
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

          {user?.isAdmin && app.githubSync?.enabled && (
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

          {user?.isAdmin && (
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
              {app.tagline && (
                <p className="apk-text-secondary max-w-2xl text-xs font-semibold sm:text-sm">
                  {app.tagline}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
                <span className="apk-text-muted font-mono font-semibold">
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
                  {primaryBuild.edition !== "Standard"
                    ? ` · ${primaryBuild.edition}`
                    : ""}
                </span>
                <span className="apk-badge-latest rounded-md px-1.5 py-0.5 font-mono text-[10px] font-extrabold">
                  {primaryBuild.isLatest ? "Latest" : primaryBuild.isPrerelease ? "Pre" : "Build"} · v{primaryBuild.version}
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleDownload(primaryBuild)}
                className="apk-btn-primary inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-extrabold"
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

              <div className="apk-text-muted flex items-center justify-between gap-2 font-mono text-[10px]">
                <span className="truncate">{primaryBuild.fileName}</span>
                <span className="shrink-0 font-bold">{primaryBuild.fileSize}</span>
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

        {/* Dynamic OS Switcher + Release Channel + Edition & Format Sub-Filters */}
        <div className="apk-divider space-y-3.5 border-t pt-5">
          {/* Row 1: Platform Tabs */}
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
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                    active ? "apk-pill-active" : "apk-pill"
                  }`}
                >
                  <span style={{ color: meta.accent }}>
                    <PlatformIcon platform={plat} className="h-4 w-4 shrink-0" />
                  </span>
                  <span>{meta.label}</span>
                  <span className="apk-badge-previous rounded-md px-1.5 py-0.5 font-mono text-[10px]">
                    {count}
                  </span>
                  {isDetected && (
                    <span className="apk-badge-edition rounded px-1.5 py-0.5 text-[9px] font-extrabold">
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
              className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                selectedTab === "all" ? "apk-pill-active" : "apk-pill"
              }`}
            >
              <Layers className="h-4 w-4 shrink-0" />
              <span>All Files</span>
              <span className="apk-badge-previous rounded-md px-1.5 py-0.5 font-mono text-[10px]">
                {app.releases.length}
              </span>
            </button>
          </div>

          {/* Row 2: Release Channel Switcher + Edition + Format Pills */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {/* Release Channel Filter (All / Stable / Pre-releases / Deprecated) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                Channel:
              </span>
              <button
                type="button"
                onClick={() => setSelectedChannel("all")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                  selectedChannel === "all" ? "apk-pill-active" : "apk-pill"
                }`}
              >
                <span>All Releases</span>
                <span className="font-mono text-[10px] opacity-80">
                  ({channelCounts.all})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedChannel("stable")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                  selectedChannel === "stable" ? "apk-pill-active" : "apk-pill"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>Stable</span>
                <span className="font-mono text-[10px] opacity-80">
                  ({channelCounts.stable})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedChannel("prerelease")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                  selectedChannel === "prerelease"
                    ? "apk-pill-amber-active"
                    : "apk-pill"
                }`}
              >
                <FlaskConical className="h-3 w-3" />
                <span>Pre-releases</span>
                <span className="font-mono text-[10px] opacity-80">
                  ({channelCounts.prerelease})
                </span>
              </button>

              {channelCounts.deprecated > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedChannel("deprecated")}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                    selectedChannel === "deprecated"
                      ? "apk-pill-rose-active"
                      : "apk-pill"
                  }`}
                >
                  <Ban className="h-3 w-3" />
                  <span>Deprecated</span>
                  <span className="font-mono text-[10px] opacity-80">
                    ({channelCounts.deprecated})
                  </span>
                </button>
              )}
            </div>

            {availableEditions.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                  Edition:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedEdition("all")}
                  className={`cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                    selectedEdition === "all"
                      ? "apk-pill-cyan-active"
                      : "apk-pill"
                  }`}
                >
                  All
                </button>
                {availableEditions.map((ed) => (
                  <button
                    key={ed}
                    type="button"
                    onClick={() => setSelectedEdition(ed)}
                    className={`cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold ${
                      selectedEdition === ed
                        ? "apk-pill-cyan-active"
                        : "apk-pill"
                    }`}
                  >
                    {ed}
                  </button>
                ))}
              </div>
            )}

            {availableFormats.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                  Format:
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedFormat("all")}
                  className={`cursor-pointer rounded-xl px-2.5 py-1 font-mono text-[11px] font-bold ${
                    selectedFormat === "all" ? "apk-pill-active" : "apk-pill"
                  }`}
                >
                  All
                </button>
                {availableFormats.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setSelectedFormat(fmt)}
                    className={`cursor-pointer rounded-xl px-2.5 py-1 font-mono text-[11px] font-bold ${
                      selectedFormat === fmt ? "apk-pill-active" : "apk-pill"
                    }`}
                  >
                    {formatExtLabel(fmt)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {user?.isAdmin && (
            <div className="mt-4 border-t border-[var(--apk-border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowDepManager((v) => !v)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                    showDepManager
                      ? "apk-pill-rose-active"
                      : "apk-btn-secondary"
                  }`}
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>
                    Manage Deprecated Versions (v1.x / v1.1.x)
                    {(app.deprecatedVersions || []).length > 0
                      ? ` · ${app.deprecatedVersions.length} rule${
                          app.deprecatedVersions.length === 1 ? "" : "s"
                        }`
                      : ""}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      showDepManager ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {mutatingDepKey === "rules-bulk" && (
                  <span className="apk-text-muted inline-flex items-center gap-1.5 text-[11px] font-semibold">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving rules...
                  </span>
                )}
              </div>

              {showDepManager && (
                <div className="apk-deprecated-card mt-3 rounded-2xl p-4">
                  <DeprecationRulePicker
                    compact
                    availableVersions={allVersionGroups.map((g) => g.version)}
                    selectedRules={app.deprecatedVersions || []}
                    disabled={mutatingDepKey !== null}
                    onChange={(nextRules) =>
                      void handleSaveDeprecationRules(nextRules)
                    }
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Install Tip */}
      {selectedTab !== "all" && (
        <div className="apk-card flex items-start gap-3 rounded-2xl p-4 text-xs">
          <Info className="apk-accent-cyan mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-0.5">
            <div className="apk-text-primary font-extrabold">
              {activeMeta.label} Installation Guide
            </div>
            <p className="apk-text-secondary leading-relaxed">
              {activeMeta.installNote}
            </p>
          </div>
        </div>
      )}

      {/* Releases Header + Search */}
      <section className="space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="apk-text-primary flex items-center gap-2 text-base font-black">
            {selectedTab === "all" ? (
              <Layers className="apk-accent-emerald h-4.5 w-4.5" />
            ) : (
              <span style={{ color: activeMeta.accent }}>
                <PlatformIcon platform={selectedTab} className="h-4.5 w-4.5" />
              </span>
            )}
            <span>
              Releases ({visibleGroups.length} version
              {visibleGroups.length === 1 ? "" : "s"})
            </span>
          </h2>

          {allVersionGroups.length > 1 && (
            <div className="relative w-full sm:w-64">
              <Search className="apk-text-muted pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5" />
              <input
                value={releaseSearch}
                onChange={(e) => setReleaseSearch(e.target.value)}
                placeholder="Filter version or filename..."
                className="apk-input w-full rounded-xl py-2 pl-8 pr-7 text-xs"
              />
              {releaseSearch && (
                <button
                  type="button"
                  onClick={() => setReleaseSearch("")}
                  className="apk-text-muted absolute right-2 top-2 p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {visibleGroups.length === 0 ? (
          <div className="apk-card apk-text-muted space-y-2 rounded-2xl p-8 text-center text-xs">
            <p className="apk-text-primary font-bold">
              No releases match the current filter.
            </p>
            {selectedChannel === "prerelease" && (
              <p>
                This app does not have any pre-release builds available right
                now.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedChannel("all");
                setSelectedEdition("all");
                setSelectedFormat("all");
                setReleaseSearch("");
              }}
              className="apk-btn-secondary mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* ==================== 1. LATEST RELEASE (CURRENT EXPANDED TYPE) ==================== */}
            {latestGroup && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                  <Sparkles className="apk-accent-emerald h-3.5 w-3.5" />
                  <span className="apk-accent-emerald">Latest Release</span>
                </div>

                <div className="apk-latest-card overflow-hidden rounded-3xl">
                  <div className="apk-divider flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="apk-text-primary font-mono text-lg font-black">
                        v{latestGroup.version}
                      </span>
                      <span className="apk-badge-latest inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                        <Sparkles className="h-2.5 w-2.5" />
                        Latest
                      </span>
                      <span className="apk-text-muted font-mono text-[11px]">
                        · {new Date(latestGroup.createdAt).toLocaleDateString()} ·{" "}
                        {latestGroup.files.length} file
                        {latestGroup.files.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {user?.isAdmin && (
                        <button
                          type="button"
                          disabled={
                            mutatingDepKey === `version:${latestGroup.version}`
                          }
                          onClick={() =>
                            void handleToggleDeprecated({
                              type: "version",
                              target: latestGroup.version,
                              currentlyDeprecated: false,
                              label: `v${latestGroup.version}`,
                            })
                          }
                          className="apk-btn-danger inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                        >
                          <Ban className="h-3 w-3" />
                          <span>Deprecate Version</span>
                        </button>
                      )}

                      {latestGroup.notes && (
                        <button
                          type="button"
                          onClick={() => setLatestNotesOpen((v) => !v)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                            latestNotesOpen
                              ? "apk-pill-active"
                              : "apk-btn-secondary"
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>
                            {latestNotesOpen
                              ? "Hide Release Notes"
                              : "Release Notes"}
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${
                              latestNotesOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      )}
                    </div>
                  </div>

                  {latestNotesOpen && latestGroup.notes && (
                    <div className="apk-divider apk-inset border-b px-5 py-4">
                      <MarkdownViewer content={latestGroup.notes} />
                    </div>
                  )}

                  <div className="apk-divider divide-y">
                    {latestGroup.files.map((rel) => renderFileRow(rel))}
                  </div>
                </div>
              </div>
            )}

            {/* ==================== 2. OLDER, PRE-RELEASE & DEPRECATED VERSIONS (ACCORDION TYPE) ==================== */}
            {olderGroups.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="apk-text-secondary flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                    <Archive className="h-3.5 w-3.5" />
                    <span>
                      {selectedChannel === "prerelease"
                        ? "Pre-release Versions"
                        : selectedChannel === "deprecated"
                          ? "Deprecated Versions"
                          : "Previous & Older Versions"}{" "}
                      ({olderGroups.length})
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={expandAllOlder}
                      className="apk-btn-secondary cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                    >
                      Expand All
                    </button>
                    <button
                      type="button"
                      onClick={collapseAllOlder}
                      className="apk-btn-secondary cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                    >
                      Collapse All
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {olderGroups.map((group) => {
                    const isOpen = openAccordions.has(group.version);
                    const uniqueFormats = Array.from(
                      new Set(group.files.map((f) => f.fileFormat))
                    );
                    const versionDownloads = group.files.reduce(
                      (sum, f) => sum + (f.downloadCount || 0),
                      0
                    );
                    const isDepMutating =
                      mutatingDepKey === `version:${group.version}`;

                    const leftAccentClass = group.isDeprecated
                      ? "border-l-4 border-l-rose-500"
                      : group.isPrerelease
                        ? "border-l-4 border-l-amber-500"
                        : "border-l-4 border-l-slate-400/50";

                    return (
                      <div
                        key={group.version}
                        className={`overflow-hidden rounded-2xl transition ${
                          group.isDeprecated
                            ? "apk-deprecated-card"
                            : "apk-card"
                        } ${leftAccentClass}`}
                      >
                        {/* Accordion Trigger Header */}
                        <div className="flex items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
                          <button
                            type="button"
                            onClick={() => toggleAccordion(group.version)}
                            aria-expanded={isOpen}
                            className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-2 text-left"
                          >
                            <ChevronDown
                              className={`apk-text-muted h-4 w-4 shrink-0 transition-transform duration-200 ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                            <span
                              className={`font-mono text-sm font-black sm:text-base ${
                                group.isDeprecated
                                  ? "apk-text-muted line-through"
                                  : "apk-text-primary"
                              }`}
                            >
                              v{group.version}
                            </span>

                            {group.isDeprecated ? (
                              <span className="apk-badge-deprecated inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                                <Ban className="h-2.5 w-2.5" />
                                Deprecated
                              </span>
                            ) : group.isPrerelease ? (
                              <span className="apk-badge-prerelease inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                                <FlaskConical className="h-2.5 w-2.5" />
                                Pre-release
                              </span>
                            ) : (
                              <span className="apk-badge-previous rounded-full px-2.5 py-0.5 text-[10px] font-bold">
                                Previous
                              </span>
                            )}

                            <span className="apk-text-muted font-mono text-[11px]">
                              · {new Date(group.createdAt).toLocaleDateString()} ·{" "}
                              {group.files.length} file
                              {group.files.length === 1 ? "" : "s"}
                              {versionDownloads > 0
                                ? ` · ${versionDownloads} dl`
                                : ""}
                            </span>

                            <span className="hidden flex-wrap items-center gap-1 sm:inline-flex">
                              {uniqueFormats.slice(0, 3).map((fmt) => (
                                <span
                                  key={fmt}
                                  className="apk-inset apk-text-secondary rounded px-1.5 py-0.5 font-mono text-[10px] font-bold"
                                >
                                  {formatExtLabel(fmt)}
                                </span>
                              ))}
                            </span>
                          </button>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {user?.isAdmin && (
                              <button
                                type="button"
                                disabled={isDepMutating}
                                onClick={() =>
                                  void handleToggleDeprecated({
                                    type: "version",
                                    target: group.version,
                                    currentlyDeprecated: group.isDeprecated,
                                    label: `v${group.version}`,
                                  })
                                }
                                title={
                                  group.isDeprecated
                                    ? "Restore version"
                                    : "Deprecate version"
                                }
                                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold disabled:opacity-50 ${
                                  group.isDeprecated
                                    ? "apk-badge-latest"
                                    : "apk-btn-danger"
                                }`}
                              >
                                {group.isDeprecated ? (
                                  <>
                                    <RotateCcw className="h-3 w-3" />
                                    <span className="hidden sm:inline">Restore</span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-3 w-3" />
                                    <span className="hidden sm:inline">Deprecate</span>
                                  </>
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => toggleAccordion(group.version)}
                              className="apk-btn-secondary cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold"
                            >
                              {isOpen ? "Hide" : "View"}
                            </button>
                          </div>
                        </div>

                        {/* Accordion Expanded Body */}
                        {isOpen && (
                          <div className="apk-divider border-t">
                            {group.isDeprecated && (
                              <div className="apk-badge-deprecated apk-divider flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 text-xs">
                                <div className="flex items-start gap-2">
                                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                                  <div>
                                    <div className="font-extrabold">
                                      This version is deprecated — downloads are
                                      disabled
                                    </div>
                                    <p className="text-[11px] opacity-90">
                                      {group.deprecationReason ||
                                        "This older APK/build has been deprecated by the maintainer. Please upgrade to the latest release."}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}

                            {group.notes && (
                              <div className="apk-divider apk-inset border-b px-5 py-4">
                                <div className="apk-text-muted mb-2 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider">
                                  <FileText className="h-3 w-3" />
                                  Release Notes
                                </div>
                                <MarkdownViewer content={group.notes} />
                              </div>
                            )}

                            <div className="apk-divider divide-y">
                              {group.files.map((rel) => renderFileRow(rel))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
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
