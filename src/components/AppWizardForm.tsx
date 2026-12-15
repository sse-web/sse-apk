"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  Filter,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { CustomSelect } from "@/components/CustomSelect";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { PlatformIcon } from "@/components/PlatformIcon";
import {
  ALL_ARCHS,
  ALL_FILE_FORMATS,
  DEFAULT_SYNC_FORMATS,
  PLATFORMS,
  PLATFORM_MAP,
  formatExtLabel,
} from "@/lib/platforms";
import type {
  ApkAppDTO,
  CpuArch,
  FileFormat,
  PlatformId,
  ReleaseBuildDTO,
} from "@/lib/types";

interface EditableRelease {
  id: string;
  version: string;
  platform: PlatformId;
  fileFormat: FileFormat;
  arch: CpuArch;
  edition: string;
  fileName: string;
  fileSize: string;
  sha256: string;
  minOsVersion: string;
  isLatest: boolean;
  isPrerelease: boolean;
  downloadCount: number;
  source: "manual" | "github";
  downloadUrl: string;
}

interface LivePreviewResult {
  repo: string;
  builds: ReleaseBuildDTO[];
  releaseNotes: Record<string, string>;
  skippedAssets: string[];
  detectedEditions: string[];
  latestAllAssets: Array<{
    name: string;
    platform: PlatformId;
    fileFormat: FileFormat;
    edition: string;
  }>;
  totalReleasesFound: number;
}

const ACCENT_SWATCHES = [
  "#10b981",
  "#38bdf8",
  "#6366f1",
  "#8b5cf6",
  "#f59e0b",
  "#f43f5e",
  "#ec4899",
  "#22c55e",
];

const QUICK_CATEGORIES = [
  "Security",
  "Study",
  "Productivity",
  "Developer Tools",
  "Utility",
  "Gaming",
  "SSE App",
];

function isValidHttpUrl(val: string): boolean {
  const s = val.trim();
  if (!s) return false;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function normalizeRepoText(raw: string): string {
  const cleaned = (raw || "")
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const parts = cleaned.split("/").filter(Boolean);
  return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : "";
}

function parseKeywords(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function createEmptyRelease(platform: PlatformId = "android"): EditableRelease {
  const fmt: FileFormat =
    platform === "windows"
      ? "exe"
      : platform === "macos"
        ? "dmg"
        : platform === "linux"
          ? "appimage"
          : platform === "ios"
            ? "ipa"
            : platform === "android"
              ? "apk"
              : "zip";
  return {
    id: `rel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    version: "1.0.0",
    platform,
    fileFormat: fmt,
    arch: "universal",
    edition: "Standard",
    fileName: `app-v1.0.0${formatExtLabel(fmt)}`,
    fileSize: "—",
    sha256: "",
    minOsVersion: "",
    isLatest: true,
    isPrerelease: false,
    downloadCount: 0,
    source: "manual",
    downloadUrl: "",
  };
}

export function AppWizardForm({
  mode,
  editSlug,
}: {
  mode: "create" | "edit";
  editSlug?: string;
}) {
  const router = useRouter();
  const { user, loading: authLoading } = useApkAuth();
  const isEdit = mode === "edit" && Boolean(editSlug);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [loadingApp, setLoadingApp] = useState(isEdit);
  const [notFound, setNotFound] = useState(false);

  // Step 1: Identity
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("SSE App");
  const [accent, setAccent] = useState("#10b981");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [descTab, setDescTab] = useState<"write" | "preview">("write");
  const [icon, setIcon] = useState("");
  const [iconSvg, setIconSvg] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [screenshotInput, setScreenshotInput] = useState("");
  const [screenshots, setScreenshots] = useState<string[]>([]);

  // Step 2: Platforms & Storefront Visibility
  const [availablePlatforms, setAvailablePlatforms] = useState<PlatformId[]>([
    "android",
  ]);
  const [published, setPublished] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState(100);

  // Step 3A: Live GitHub Releases Auto-Fetch (Zero DB Bloat!)
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [syncRepo, setSyncRepo] = useState("");
  const [syncIncludeRaw, setSyncIncludeRaw] = useState("");
  const [syncExcludeRaw, setSyncExcludeRaw] = useState("");
  const [syncFormats, setSyncFormats] = useState<FileFormat[]>([
    ...DEFAULT_SYNC_FORMATS,
  ]);
  const [syncPrereleases, setSyncPrereleases] = useState(false);
  const [syncMaxReleases, setSyncMaxReleases] = useState(5);
  const [testingSync, setTestingSync] = useState(false);
  const [syncPreview, setSyncPreview] = useState<LivePreviewResult | null>(null);

  // Step 3B: Manual Release Files + Deduplicated Version Notes
  const [manualReleases, setManualReleases] = useState<EditableRelease[]>([]);
  const [releaseNotes, setReleaseNotes] = useState<Record<string, string>>({});
  const [noteVersionDraft, setNoteVersionDraft] = useState("1.0.0");
  const [notePreview, setNotePreview] = useState(false);

  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Load existing app when editing
  useEffect(() => {
    if (!isEdit || !editSlug || authLoading || !user?.isAdmin) return;
    setLoadingApp(true);
    fetch("/api/admin/apps", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = (d?.apps || []) as ApkAppDTO[];
        const found = list.find(
          (a) => a.slug.toLowerCase() === editSlug.toLowerCase()
        );
        if (!found) {
          setNotFound(true);
          return;
        }
        setName(found.name);
        setSlug(found.slug);
        setCategory(found.category || "SSE App");
        setAccent(found.accent || "#10b981");
        setTagline(found.tagline || "");
        setDescription(found.description || "");
        setIcon(found.icon || "");
        setIconSvg(found.iconSvg || "");
        setWebsiteUrl(found.websiteUrl || "");
        setGithubUrl(found.githubUrl || "");
        setScreenshots(found.screenshots || []);
        setAvailablePlatforms(
          found.availablePlatforms.length > 0
            ? found.availablePlatforms
            : ["android"]
        );
        setPublished(found.published);
        setFeatured(found.featured);
        setSortOrder(found.sortOrder ?? 100);
        setReleaseNotes(found.releaseNotes || {});

        if (found.githubSync?.enabled) {
          setSyncEnabled(true);
          setSyncRepo(found.githubSync.repo || found.githubUrl || "");
          setSyncIncludeRaw((found.githubSync.includeKeywords || []).join(", "));
          setSyncExcludeRaw((found.githubSync.excludeKeywords || []).join(", "));
          setSyncFormats(
            found.githubSync.includeFormats?.length > 0
              ? found.githubSync.includeFormats
              : [...DEFAULT_SYNC_FORMATS]
          );
          setSyncPrereleases(Boolean(found.githubSync.includePrereleases));
          setSyncMaxReleases(found.githubSync.maxReleases || 5);
        } else {
          setSyncEnabled(false);
          setSyncRepo(found.githubUrl || "");
        }

        const onlyManual = found.releases
          .filter((r) => r.source !== "github")
          .map((r) => ({
            id: r.id,
            version: r.version,
            platform: r.platform,
            fileFormat: r.fileFormat,
            arch: r.arch,
            edition: r.edition || "Standard",
            fileName: r.fileName,
            fileSize: r.fileSize,
            sha256: r.sha256 || "",
            minOsVersion: r.minOsVersion || "",
            isLatest: r.isLatest,
            isPrerelease: r.isPrerelease,
            downloadCount: r.downloadCount,
            source: "manual" as const,
            downloadUrl: r.downloadUrl || "",
          }));
        setManualReleases(onlyManual);
        if (onlyManual[0]?.version) {
          setNoteVersionDraft(onlyManual[0].version);
        }
      })
      .catch(() => setSaveError("Could not load app data."))
      .finally(() => setLoadingApp(false));
  }, [isEdit, editSlug, authLoading, user]);

  // Pre-fill syncRepo from Step 1 GitHub URL
  useEffect(() => {
    if (githubUrl.trim() && !syncRepo.trim()) {
      setSyncRepo(githubUrl.trim());
    }
  }, [githubUrl, syncRepo]);

  // =========================================================================
  // STRICT PER-STEP VALIDATION GATES
  // =========================================================================
  const step1Issues = useMemo(() => {
    const errs: string[] = [];
    if (name.trim().length < 2)
      errs.push("App Name (at least 2 characters) is required.");
    if (tagline.trim().length < 5)
      errs.push("Short Tagline (at least 5 characters) is required.");
    if (!/^#[0-9a-fA-F]{6}$/.test(accent.trim()))
      errs.push("Accent colour must be a 6-digit hex code (e.g. #10b981).");
    if (icon.trim() && !isValidHttpUrl(icon))
      errs.push("Icon URL must start with https:// or http://.");
    if (websiteUrl.trim() && !isValidHttpUrl(websiteUrl))
      errs.push("Website URL must start with https:// or http://.");
    if (githubUrl.trim() && !isValidHttpUrl(githubUrl))
      errs.push("GitHub Repo URL must start with https:// or http://.");
    return errs;
  }, [name, tagline, accent, icon, websiteUrl, githubUrl]);

  const step1Valid = step1Issues.length === 0;

  const step2Issues = useMemo(() => {
    const errs: string[] = [];
    if (availablePlatforms.length === 0) {
      errs.push("Select at least 1 supported OS platform.");
    }
    return errs;
  }, [availablePlatforms]);

  const step2Valid = step1Valid && step2Issues.length === 0;

  const normalizedSyncRepo = useMemo(
    () => normalizeRepoText(syncRepo),
    [syncRepo]
  );

  const step3Issues = useMemo(() => {
    const errs: string[] = [];
    const hasValidSync =
      syncEnabled && Boolean(normalizedSyncRepo) && syncFormats.length > 0;

    if (syncEnabled && !normalizedSyncRepo) {
      errs.push(
        "Enter a valid GitHub repository (owner/repo) for Live Auto-Fetch, or switch Auto-Fetch off."
      );
    }
    if (syncEnabled && syncFormats.length === 0) {
      errs.push("Select at least 1 allowed file format (e.g. .apk) for Auto-Fetch.");
    }

    manualReleases.forEach((r, idx) => {
      if (!r.version.trim()) errs.push(`Manual File #${idx + 1} needs a Version.`);
      if (!r.fileName.trim()) errs.push(`Manual File #${idx + 1} needs a File Name.`);
      if (!isValidHttpUrl(r.downloadUrl)) {
        errs.push(`Manual File #${idx + 1} needs a valid https:// Download URL.`);
      }
    });

    if (!hasValidSync && manualReleases.length === 0) {
      errs.push(
        "Enable Live GitHub Auto-Fetch (with owner/repo) OR add at least 1 manual release file."
      );
    }
    return errs;
  }, [syncEnabled, normalizedSyncRepo, syncFormats.length, manualReleases]);

  const step3Valid = step2Valid && step3Issues.length === 0;

  const maxUnlockedStep: 1 | 2 | 3 | 4 = !step1Valid
    ? 1
    : !step2Valid
      ? 2
      : !step3Valid
        ? 3
        : 4;

  function tryGoToStep(target: 1 | 2 | 3 | 4) {
    setStepNotice(null);
    if (target <= step) {
      setStep(target);
      return;
    }
    if (target > maxUnlockedStep) {
      if (maxUnlockedStep === 1) setStepNotice(step1Issues[0]);
      else if (maxUnlockedStep === 2) setStepNotice(step2Issues[0]);
      else if (maxUnlockedStep === 3) setStepNotice(step3Issues[0]);
      return;
    }
    setStep(target);
  }

  function handleNext() {
    setStepNotice(null);
    if (step === 1) {
      if (!step1Valid) return setStepNotice(step1Issues[0]);
      setStep(2);
    } else if (step === 2) {
      if (!step2Valid) return setStepNotice(step2Issues[0]);
      setStep(3);
    } else if (step === 3) {
      if (!step3Valid) return setStepNotice(step3Issues[0]);
      setStep(4);
    }
  }

  function togglePlatform(plat: PlatformId) {
    setAvailablePlatforms((prev) =>
      prev.includes(plat) ? prev.filter((p) => p !== plat) : [...prev, plat]
    );
  }

  function toggleSyncFormat(fmt: FileFormat) {
    setSyncFormats((prev) =>
      prev.includes(fmt) ? prev.filter((f) => f !== fmt) : [...prev, fmt]
    );
  }

  function addScreenshot() {
    const clean = screenshotInput.trim();
    if (!clean) return;
    if (!isValidHttpUrl(clean)) {
      setStepNotice("Screenshot URL must start with https:// or http://");
      return;
    }
    if (screenshots.length >= 6) {
      setStepNotice("Maximum 6 screenshots allowed.");
      return;
    }
    if (!screenshots.includes(clean)) {
      setScreenshots((prev) => [...prev, clean]);
    }
    setScreenshotInput("");
    setStepNotice(null);
  }

  function updateManualRelease(idx: number, patch: Partial<EditableRelease>) {
    setManualReleases((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  }

  async function testLiveGitHubSync() {
    if (!normalizedSyncRepo) {
      setStepNotice("Enter a GitHub repo as owner/repo (e.g. sse-web/focusflow) first.");
      return;
    }
    setTestingSync(true);
    setStepNotice(null);
    try {
      const qs = new URLSearchParams({
        repo: normalizedSyncRepo,
        formats: syncFormats.join(","),
        maxReleases: String(syncMaxReleases),
        refresh: "1",
      });
      if (syncIncludeRaw.trim()) qs.set("include", syncIncludeRaw.trim());
      if (syncExcludeRaw.trim()) qs.set("exclude", syncExcludeRaw.trim());
      if (syncPrereleases) qs.set("prereleases", "1");

      const res = await fetch(`/api/admin/github-release?${qs.toString()}`, {
        cache: "no-store",
        credentials: "include",
      });
      const j = await res.json();
      if (!res.ok) {
        setStepNotice(j.error || "Could not preview GitHub releases.");
        return;
      }
      setSyncPreview(j as LivePreviewResult);

      // Auto-add any platforms discovered in the matched builds
      const foundPlats = ((j.builds || []) as ReleaseBuildDTO[]).map(
        (b) => b.platform
      );
      if (foundPlats.length > 0) {
        setAvailablePlatforms((prev) =>
          Array.from(new Set([...prev, ...foundPlats]))
        );
      }
    } catch {
      setStepNotice("Network error while testing GitHub Auto-Fetch.");
    } finally {
      setTestingSync(false);
    }
  }

  async function handlePublish() {
    if (!step3Valid) {
      setSaveError("Complete all required steps before publishing.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const githubSyncPayload =
        syncEnabled && normalizedSyncRepo
          ? {
              enabled: true,
              repo: normalizedSyncRepo,
              includeKeywords: parseKeywords(syncIncludeRaw),
              excludeKeywords: parseKeywords(syncExcludeRaw),
              includeFormats: syncFormats,
              includePrereleases: syncPrereleases,
              maxReleases: syncMaxReleases,
            }
          : null;

      const res = await fetch("/api/admin/apps", {
        method: isEdit ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: isEdit ? editSlug : slug.trim() || undefined,
          name: name.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          category: category.trim() || "SSE App",
          accent: accent.trim(),
          icon: icon.trim(),
          iconSvg: iconSvg.trim(),
          websiteUrl: websiteUrl.trim(),
          githubUrl:
            githubUrl.trim() ||
            (normalizedSyncRepo ? `https://github.com/${normalizedSyncRepo}` : ""),
          screenshots,
          githubSync: githubSyncPayload,
          releaseNotes,
          availablePlatforms,
          releases: manualReleases.map((r) => ({
            ...r,
            sha256: r.sha256.trim() || null,
            minOsVersion: r.minOsVersion.trim() || null,
            changelog: "",
            source: "manual",
          })),
          published,
          featured,
          sortOrder: Number(sortOrder) || 100,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setSaveError(j.error || "Could not save app.");
        return;
      }
      router.push(`/app/${encodeURIComponent(j.slug || slug || editSlug || "")}`);
      router.refresh();
    } catch {
      setSaveError("Network error while saving app.");
    } finally {
      setSaving(false);
    }
  }

  const platformSelectOptions = useMemo(
    () => PLATFORMS.map((p) => ({ value: p.id, label: p.label })),
    []
  );

  if (authLoading || loadingApp) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="apk-card h-14 animate-pulse rounded-2xl" />
        <div className="apk-card h-96 animate-pulse rounded-3xl" />
      </div>
    );
  }

  if (!user?.isAdmin) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <Lock className="mx-auto h-9 w-9 text-rose-400" />
        <h1 className="apk-text-primary text-lg font-black">
          Admin Access Required
        </h1>
        <p className="apk-text-muted text-xs">
          Only SSE Admins or Heads can add or edit apps on SSE APK.
        </p>
        <Link
          href="/"
          className="inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white"
        >
          Back to SSE APK
        </Link>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <AlertTriangle className="mx-auto h-9 w-9 text-amber-400" />
        <h1 className="apk-text-primary text-lg font-black">App Not Found</h1>
        <Link
          href="/studio"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Studio
        </Link>
      </div>
    );
  }

  const stepsMeta: Array<{
    num: 1 | 2 | 3 | 4;
    title: string;
    subtitle: string;
    done: boolean;
    locked: boolean;
  }> = [
    {
      num: 1,
      title: "App Identity",
      subtitle: "Name, Icon & Bio",
      done: step1Valid && step > 1,
      locked: false,
    },
    {
      num: 2,
      title: "OS Platforms",
      subtitle: "Android, Win, Mac...",
      done: step2Valid && step > 2,
      locked: !step1Valid,
    },
    {
      num: 3,
      title: "Auto-Fetch / Files",
      subtitle: "GitHub Live Sync",
      done: step3Valid && step > 3,
      locked: !step2Valid,
    },
    {
      num: 4,
      title: "Review & Publish",
      subtitle: "Live Preview",
      done: false,
      locked: !step3Valid,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Publisher Studio
          </Link>
          <h1 className="apk-text-primary mt-1 text-2xl font-black tracking-tight sm:text-3xl">
            {isEdit ? `Edit App · ${name || editSlug}` : "Add New App"}
          </h1>
        </div>
        <div className="apk-inset apk-text-muted rounded-xl px-3 py-1.5 font-mono text-[11px] font-bold">
          Step {step} of 4
        </div>
      </div>

      {/* Locked 4-Step Progress Bar */}
      <div className="apk-card rounded-3xl p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {stepsMeta.map((s) => {
            const active = step === s.num;
            return (
              <button
                key={s.num}
                type="button"
                disabled={s.locked}
                onClick={() => tryGoToStep(s.num)}
                className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-emerald-500 bg-emerald-500/15"
                    : s.done
                      ? "cursor-pointer border-emerald-500/35 bg-emerald-500/8 hover:border-emerald-500/60"
                      : s.locked
                        ? "apk-inset cursor-not-allowed opacity-50"
                        : "apk-inset cursor-pointer hover:border-emerald-500/45"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                    s.done
                      ? "bg-emerald-500 text-slate-950"
                      : active
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-700/70 text-slate-300"
                  }`}
                >
                  {s.done ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : s.locked ? (
                    <Lock className="h-3 w-3" />
                  ) : (
                    s.num
                  )}
                </span>
                <div className="min-w-0">
                  <div className="apk-text-primary truncate text-xs font-extrabold">
                    {s.title}
                  </div>
                  <div className="apk-text-muted truncate text-[10px]">
                    {s.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {(stepNotice || saveError) && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs font-semibold text-rose-400">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{saveError || stepNotice}</span>
        </div>
      )}

      {/* ==================== STEP 1: IDENTITY ==================== */}
      {step === 1 && (
        <section className="apk-card space-y-5 rounded-3xl p-5 sm:p-6">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              Step 1 of 4
            </div>
            <h2 className="apk-text-primary mt-0.5 text-lg font-black">
              App Identity, Branding &amp; Description
            </h2>
            <p className="apk-text-muted mt-0.5 text-xs">
              Complete the required fields (*) to unlock Step 2. Tip: you can
              add <strong>FocusFlow</strong> and <strong>FocusFlow Lite</strong>{" "}
              as separate apps pointing to the same GitHub repo using filters in
              Step 3!
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="apk-text-secondary mb-1.5 block text-xs font-bold">
                App Name *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. FocusFlow or FocusFlow Lite"
                className="apk-input w-full rounded-xl px-3.5 py-2.5 text-xs font-semibold"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="apk-text-secondary mb-1.5 block text-xs font-bold">
                URL Slug {isEdit ? "(locked)" : "(auto if blank)"}
              </label>
              <input
                disabled={isEdit}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="focusflow-lite"
                className="apk-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs disabled:opacity-55"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="apk-text-secondary mb-1.5 block text-xs font-bold">
                Category
              </label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Productivity"
                className="apk-input w-full rounded-xl px-3.5 py-2.5 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="apk-text-muted text-[10px] font-bold uppercase">
              Quick Categories:
            </span>
            {QUICK_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[10px] font-bold transition ${
                  category === c
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                    : "apk-inset apk-text-muted hover:text-emerald-400"
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div>
            <label className="apk-text-secondary mb-1.5 block text-xs font-bold">
              Short Tagline *
            </label>
            <input
              maxLength={160}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Distraction-free focus timer, blocker & study task tracker."
              className="apk-input w-full rounded-xl px-3.5 py-2.5 text-xs"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="apk-text-secondary text-xs font-bold">
                Full Description (Markdown + Shiki Code Blocks)
              </label>
              <div className="apk-inset inline-flex rounded-xl p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setDescTab("write")}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 ${
                    descTab === "write"
                      ? "bg-emerald-600 text-white"
                      : "apk-text-muted"
                  }`}
                >
                  Write
                </button>
                <button
                  type="button"
                  onClick={() => setDescTab("preview")}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 ${
                    descTab === "preview"
                      ? "bg-emerald-600 text-white"
                      : "apk-text-muted"
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  Shiki Preview
                </button>
              </div>
            </div>
            {descTab === "write" ? (
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Write features, requirements, or install instructions in Markdown..."
                className="apk-input w-full resize-y rounded-2xl px-3.5 py-2.5 font-mono text-xs leading-relaxed"
              />
            ) : (
              <div className="apk-inset min-h-28 rounded-2xl p-4">
                <MarkdownViewer
                  content={description}
                  emptyText="Nothing written yet."
                />
              </div>
            )}
          </div>

          <div className="apk-inset grid grid-cols-1 gap-4 rounded-2xl p-4 sm:grid-cols-12">
            <div className="flex items-center gap-3 sm:col-span-4">
              <AppIconBadge
                name={name || "SSE App"}
                accent={accent}
                icon={icon.trim() || null}
                iconSvg={iconSvg.trim() || null}
                size="lg"
              />
              <div className="min-w-0">
                <div className="apk-text-primary text-xs font-extrabold">
                  Icon Preview
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAccent(hex)}
                      aria-label={`Color ${hex}`}
                      className={`h-5 w-5 cursor-pointer rounded-full border-2 transition ${
                        accent.toLowerCase() === hex
                          ? "scale-110 border-white"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 sm:col-span-8">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  placeholder="Icon Image URL (https://.../logo.png)"
                  className="apk-input rounded-xl px-3 py-2 text-xs sm:col-span-2"
                />
                <input
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  placeholder="#10b981"
                  className="apk-input rounded-xl px-3 py-2 font-mono text-xs"
                />
              </div>
              <input
                value={iconSvg}
                onChange={(e) => setIconSvg(e.target.value)}
                placeholder="Or paste raw <svg viewBox='0 0 24 24'>...</svg> (optional)"
                className="apk-input w-full rounded-xl px-3 py-2 font-mono text-[11px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="apk-text-secondary mb-1.5 block text-xs font-bold">
                Official Website URL (optional)
              </label>
              <input
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://..."
                className="apk-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="apk-text-secondary mb-1.5 block text-xs font-bold">
                GitHub Repo URL (pre-fills Step 3 Live Auto-Fetch)
              </label>
              <input
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/sse-web/focusflow"
                className="apk-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="apk-text-secondary flex items-center gap-1.5 text-xs font-bold">
              <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
              App Screenshots (optional, up to 6 URLs)
            </label>
            <div className="flex gap-2">
              <input
                value={screenshotInput}
                onChange={(e) => setScreenshotInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addScreenshot();
                  }
                }}
                placeholder="https://.../screenshot.png"
                className="apk-input flex-1 rounded-xl px-3 py-2 font-mono text-xs"
              />
              <button
                type="button"
                onClick={addScreenshot}
                className="apk-inset apk-text-primary inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold hover:border-emerald-500"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-400" />
                Add
              </button>
            </div>
            {screenshots.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {screenshots.map((url, idx) => (
                  <div
                    key={url}
                    className="apk-inset inline-flex items-center gap-2 rounded-xl px-3 py-1.5 font-mono text-[11px]"
                  >
                    <span>Screenshot #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setScreenshots((prev) => prev.filter((u) => u !== url))
                      }
                      className="text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================== STEP 2: PLATFORMS ==================== */}
      {step === 2 && (
        <section className="apk-card space-y-5 rounded-3xl p-5 sm:p-6">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              Step 2 of 4
            </div>
            <h2 className="apk-text-primary mt-0.5 text-lg font-black">
              Select Supported Operating Systems
            </h2>
            <p className="apk-text-muted mt-0.5 text-xs">
              Pick every OS this app supports (multi-select). At least 1 OS is
              required before unlocking Step 3.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PLATFORMS.map((p) => {
              const active = availablePlatforms.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePlatform(p.id)}
                  className={`flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-4 text-left transition ${
                    active
                      ? "border-emerald-500 bg-emerald-500/15 shadow-sm"
                      : "apk-inset hover:border-emerald-500/45"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `${p.accent}20`,
                        color: p.accent,
                      }}
                    >
                      <PlatformIcon platform={p.id} className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="apk-text-primary text-sm font-extrabold">
                        {p.label}
                      </div>
                      <div className="apk-text-muted mt-0.5 font-mono text-[10px]">
                        {p.formats.map(formatExtLabel).join(" · ")}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? "border-emerald-500 bg-emerald-500 text-slate-950"
                        : "border-slate-600"
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="apk-inset grid grid-cols-1 gap-4 rounded-2xl p-4 sm:grid-cols-3">
            <label className="apk-text-secondary flex cursor-pointer items-center gap-2.5 text-xs font-bold">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Published on Storefront
            </label>

            <label className="apk-text-secondary flex cursor-pointer items-center gap-2.5 text-xs font-bold">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              Featured App Badge
            </label>

            <div className="flex items-center gap-2">
              <label className="apk-text-muted text-xs font-bold">
                Sort Order:
              </label>
              <input
                type="number"
                min={1}
                max={999}
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="apk-input w-24 rounded-xl px-3 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
        </section>
      )}

      {/* ==================== STEP 3: LIVE AUTO-FETCH & MANUAL FILES ==================== */}
      {step === 3 && (
        <section className="apk-card space-y-5 rounded-3xl p-5 sm:p-6">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              Step 3 of 4
            </div>
            <h2 className="apk-text-primary mt-0.5 text-lg font-black">
              Live GitHub Releases Auto-Fetch &amp; Asset Filters
            </h2>
            <p className="apk-text-muted mt-0.5 text-xs">
              Connect your GitHub repository so APKs, EXEs, DMGs, and IPAs are{" "}
              <strong>auto-fetched live</strong> with zero MongoDB bloat and no
              duplicated changelogs.
            </p>
          </div>

          {/* Live GitHub Auto-Fetch Card */}
          <div className="apk-inset space-y-4 rounded-2xl border-cyan-500/35 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="apk-text-primary flex cursor-pointer items-center gap-2.5 text-sm font-black">
                <input
                  type="checkbox"
                  checked={syncEnabled}
                  onChange={(e) => setSyncEnabled(e.target.checked)}
                  className="h-4.5 w-4.5 accent-emerald-500"
                />
                <RefreshCw className="h-4 w-4 text-cyan-400" />
                Enable Live Auto-Fetch from GitHub Releases (Recommended)
              </label>
              <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-cyan-400">
                Zero DB Bloat · ETag Cached
              </span>
            </div>

            {syncEnabled && (
              <div className="space-y-4 pt-1">
                {/* Multi-App / FocusFlow + FocusFlow Lite Tip */}
                <div className="apk-card rounded-xl border-emerald-500/25 p-3 text-[11px] leading-relaxed">
                  <div className="flex items-center gap-1.5 font-extrabold text-emerald-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    Have 2 APKs in 1 Release (e.g. FocusFlow &amp; FocusFlow Lite + .apk &amp; .aab)?
                  </div>
                  <p className="apk-text-muted mt-1">
                    • To list them as <strong>separate apps</strong>: create{" "}
                    <em>FocusFlow</em> with{" "}
                    <code className="text-amber-400">Exclude: lite</code> and{" "}
                    <em>FocusFlow Lite</em> with{" "}
                    <code className="text-emerald-400">Include: lite</code>.
                    <br />• To keep <strong>both in 1 app</strong>: leave
                    Include/Exclude blank — SSE APK auto-tags them as{" "}
                    <strong>Standard</strong> &amp; <strong>Lite</strong>{" "}
                    editions with Edition filter pills!
                    <br />• <code>.aab</code> (Play Store bundle) is{" "}
                    <strong>off by default</strong> so users only get directly
                    installable <code>.apk</code> files.
                  </p>
                </div>

                {/* Repo + Max Releases + Prereleases */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <label className="apk-text-secondary mb-1 block text-xs font-bold">
                      GitHub Repository (owner/repo) *
                    </label>
                    <input
                      value={syncRepo}
                      onChange={(e) => setSyncRepo(e.target.value)}
                      placeholder="e.g. sse-web/focusflow"
                      className="apk-input w-full rounded-xl px-3.5 py-2 font-mono text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="apk-text-secondary mb-1 block text-xs font-bold">
                      Max Releases to Fetch
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={syncMaxReleases}
                      onChange={(e) =>
                        setSyncMaxReleases(
                          Math.max(1, Math.min(12, Number(e.target.value) || 5))
                        )
                      }
                      className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div className="flex items-end pb-2 sm:col-span-3">
                    <label className="apk-text-secondary flex cursor-pointer items-center gap-2 text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={syncPrereleases}
                        onChange={(e) => setSyncPrereleases(e.target.checked)}
                        className="h-4 w-4 accent-amber-500"
                      />
                      Include Pre-releases
                    </label>
                  </div>
                </div>

                {/* Filename Include / Exclude Keyword Filters */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="apk-text-secondary mb-1 flex items-center gap-1 text-xs font-bold">
                      <Filter className="h-3 w-3 text-emerald-400" />
                      Include Only Filenames Containing (optional)
                    </label>
                    <input
                      value={syncIncludeRaw}
                      onChange={(e) => setSyncIncludeRaw(e.target.value)}
                      placeholder="e.g. lite  (comma separated)"
                      className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="apk-text-secondary mb-1 flex items-center gap-1 text-xs font-bold">
                      <Filter className="h-3 w-3 text-amber-400" />
                      Exclude Filenames Containing (optional)
                    </label>
                    <input
                      value={syncExcludeRaw}
                      onChange={(e) => setSyncExcludeRaw(e.target.value)}
                      placeholder="e.g. lite, debug  (comma separated)"
                      className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Allowed File Formats Checkboxes */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="apk-text-secondary text-xs font-bold">
                      Allowed File Formats (unchecked formats like .aab are skipped)
                    </label>
                    <div className="flex gap-1.5 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setSyncFormats(["apk"])}
                        className="apk-card apk-text-secondary cursor-pointer rounded-lg px-2 py-0.5 hover:text-emerald-400"
                      >
                        Only .apk
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncFormats([...DEFAULT_SYNC_FORMATS])}
                        className="apk-card apk-text-secondary cursor-pointer rounded-lg px-2 py-0.5 hover:text-emerald-400"
                      >
                        Direct Installable (No .aab)
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_FILE_FORMATS.filter((f) => f.value !== "other").map(
                      (fmt) => {
                        const active = syncFormats.includes(fmt.value);
                        return (
                          <button
                            key={fmt.value}
                            type="button"
                            onClick={() => toggleSyncFormat(fmt.value)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                              active
                                ? fmt.value === "aab"
                                  ? "border-amber-500 bg-amber-500/15 text-amber-400"
                                  : "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                                : "apk-card apk-text-muted opacity-65 hover:opacity-100"
                            }`}
                          >
                            <span>{formatExtLabel(fmt.value)}</span>
                            {active && <Check className="h-3 w-3" />}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* Test & Live Preview Button */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="apk-text-muted font-mono text-[11px]">
                    {normalizedSyncRepo
                      ? `Will auto-fetch live from github.com/${normalizedSyncRepo}`
                      : "Enter owner/repo above to test"}
                  </span>
                  <button
                    type="button"
                    disabled={testingSync || !normalizedSyncRepo}
                    onClick={() => void testLiveGitHubSync()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-cyan-500 disabled:opacity-45"
                  >
                    {testingSync ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {testingSync ? "Fetching..." : "Test & Preview Live Match"}
                  </button>
                </div>

                {/* Live Sync Test Results */}
                {syncPreview && (
                  <div className="apk-card space-y-3 rounded-2xl border-emerald-500/35 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-emerald-400">
                        Matched {syncPreview.builds.length} file(s) across{" "}
                        {Object.keys(syncPreview.releaseNotes).length || 1}{" "}
                        release(s)
                      </span>
                      {syncPreview.detectedEditions.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {syncPreview.detectedEditions.map((ed) => (
                            <span
                              key={ed}
                              className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-400"
                            >
                              Edition: {ed}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {syncPreview.builds.length > 0 ? (
                      <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                        {syncPreview.builds.map((b) => (
                          <div
                            key={b.id}
                            className="apk-inset flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 font-mono text-[11px]"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <PlatformIcon
                                platform={b.platform}
                                className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                              />
                              <span className="apk-text-primary truncate font-bold">
                                {b.fileName}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5 text-[10px]">
                              {b.edition !== "Standard" && (
                                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-bold text-cyan-400">
                                  {b.edition}
                                </span>
                              )}
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-400">
                                {formatExtLabel(b.fileFormat)}
                              </span>
                              <span className="apk-text-muted">
                                v{b.version} · {b.fileSize}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-amber-400">
                        No files matched your current Include/Exclude or Format
                        filters. Adjust the filters above and test again.
                      </div>
                    )}

                    {syncPreview.skippedAssets.length > 0 && (
                      <div className="apk-text-muted text-[10px]">
                        Skipped {syncPreview.skippedAssets.length} file(s):{" "}
                        {syncPreview.skippedAssets.slice(0, 6).join(", ")}
                        {syncPreview.skippedAssets.length > 6 ? "..." : ""}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Optional Manual Direct Files Section */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="apk-text-primary text-xs font-extrabold uppercase tracking-wider">
                  Manual Direct Files (Optional · {manualReleases.length})
                </div>
                <p className="apk-text-muted text-[11px]">
                  Add direct file URLs hosted outside GitHub Releases (e.g.
                  Cloudflare R2, CDN, Drive) or when Auto-Fetch is turned off.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {availablePlatforms.slice(0, 4).map((plat) => (
                  <button
                    key={plat}
                    type="button"
                    onClick={() =>
                      setManualReleases((prev) => [
                        ...prev,
                        createEmptyRelease(plat),
                      ])
                    }
                    className="apk-inset apk-text-primary inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold hover:border-emerald-500"
                  >
                    <Plus className="h-3 w-3 text-emerald-400" />
                    Add {PLATFORM_MAP[plat].shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {manualReleases.length === 0 && !syncEnabled && (
              <div className="apk-inset rounded-2xl border-dashed p-8 text-center">
                <Package className="mx-auto h-8 w-8 text-emerald-400" />
                <div className="apk-text-primary mt-2 text-xs font-extrabold">
                  No manual files added yet
                </div>
                <p className="apk-text-muted mt-1 text-[11px]">
                  Enable Live GitHub Auto-Fetch above or add at least 1 manual
                  download file.
                </p>
              </div>
            )}

            {manualReleases.length > 0 && (
              <div className="space-y-3">
                {manualReleases.map((rel, idx) => (
                  <div
                    key={rel.id}
                    className="apk-inset space-y-3 rounded-2xl p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="apk-text-primary inline-flex items-center gap-2 text-xs font-extrabold">
                        <PlatformIcon
                          platform={rel.platform}
                          className="h-4 w-4 text-emerald-400"
                        />
                        Manual File #{idx + 1} ·{" "}
                        {PLATFORM_MAP[rel.platform].label} (
                        {formatExtLabel(rel.fileFormat)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setManualReleases((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="cursor-pointer rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          OS
                        </label>
                        <CustomSelect
                          value={rel.platform}
                          onChange={(v) =>
                            updateManualRelease(idx, {
                              platform: v as PlatformId,
                            })
                          }
                          options={platformSelectOptions}
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          Format
                        </label>
                        <CustomSelect
                          value={rel.fileFormat}
                          onChange={(v) =>
                            updateManualRelease(idx, {
                              fileFormat: v as FileFormat,
                            })
                          }
                          options={ALL_FILE_FORMATS}
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          Arch
                        </label>
                        <CustomSelect
                          value={rel.arch}
                          onChange={(v) =>
                            updateManualRelease(idx, { arch: v as CpuArch })
                          }
                          options={ALL_ARCHS}
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          Edition
                        </label>
                        <input
                          value={rel.edition}
                          onChange={(e) =>
                            updateManualRelease(idx, { edition: e.target.value })
                          }
                          placeholder="Standard / Lite"
                          className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          Version *
                        </label>
                        <input
                          value={rel.version}
                          onChange={(e) =>
                            updateManualRelease(idx, { version: e.target.value })
                          }
                          placeholder="1.0.0"
                          className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        value={rel.fileName}
                        onChange={(e) =>
                          updateManualRelease(idx, { fileName: e.target.value })
                        }
                        placeholder="focusflow-v1.0.0.apk"
                        className="apk-input rounded-xl px-3 py-2 font-mono text-xs"
                      />
                      <input
                        value={rel.fileSize}
                        onChange={(e) =>
                          updateManualRelease(idx, { fileSize: e.target.value })
                        }
                        placeholder="File Size (e.g. 28.4 MB)"
                        className="apk-input rounded-xl px-3 py-2 font-mono text-xs"
                      />
                      <input
                        value={rel.sha256}
                        onChange={(e) =>
                          updateManualRelease(idx, { sha256: e.target.value })
                        }
                        placeholder="Optional SHA-256"
                        className="apk-input rounded-xl px-3 py-2 font-mono text-xs"
                      />
                    </div>

                    <input
                      value={rel.downloadUrl}
                      onChange={(e) =>
                        updateManualRelease(idx, {
                          downloadUrl: e.target.value,
                        })
                      }
                      placeholder="https://... direct file URL (proxied through /api/download)"
                      className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>
                ))}

                {/* Single Shared Version Release Notes Editor (Never duplicated per file!) */}
                <div className="apk-inset space-y-2.5 rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="apk-text-primary flex items-center gap-1.5 text-xs font-extrabold">
                      <FileText className="h-3.5 w-3.5 text-emerald-400" />
                      Shared Version Release Notes (Markdown + Shiki)
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        value={noteVersionDraft}
                        onChange={(e) => setNoteVersionDraft(e.target.value)}
                        placeholder="1.0.0"
                        className="apk-input w-24 rounded-lg px-2 py-1 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => setNotePreview((v) => !v)}
                        className="apk-card apk-text-secondary inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold hover:text-emerald-400"
                      >
                        <Eye className="h-3 w-3" />
                        {notePreview ? "Edit" : "Preview"}
                      </button>
                    </div>
                  </div>

                  {notePreview ? (
                    <div className="apk-card rounded-xl p-3.5">
                      <MarkdownViewer
                        content={releaseNotes[noteVersionDraft.trim()] || ""}
                      />
                    </div>
                  ) : (
                    <textarea
                      rows={4}
                      value={releaseNotes[noteVersionDraft.trim()] || ""}
                      onChange={(e) => {
                        const k = noteVersionDraft.trim().replace(/^v/i, "");
                        if (!k) return;
                        setReleaseNotes((prev) => ({
                          ...prev,
                          [k]: e.target.value,
                        }));
                      }}
                      placeholder={"### What's New\n- Faster startup and smaller APK size"}
                      className="apk-input w-full resize-y rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ==================== STEP 4: REVIEW & PUBLISH ==================== */}
      {step === 4 && (
        <section className="apk-card space-y-5 rounded-3xl border-emerald-500/35 p-5 sm:p-6">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              Step 4 of 4 — Ready to Launch
            </div>
            <h2 className="apk-text-primary mt-0.5 text-lg font-black">
              Live Preview &amp; Publish Confirmation
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="apk-inset space-y-3 rounded-2xl p-4 lg:col-span-5">
              <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                Storefront Card Preview
              </div>
              <div className="apk-card space-y-3 rounded-2xl p-4">
                <div className="flex items-start gap-3">
                  <AppIconBadge
                    name={name}
                    accent={accent}
                    icon={icon.trim() || null}
                    iconSvg={iconSvg.trim() || null}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="apk-text-primary text-sm font-black">
                        {name}
                      </span>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                        {category}
                      </span>
                      {syncEnabled && normalizedSyncRepo && (
                        <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[9px] font-extrabold text-cyan-400">
                          Live Auto-Fetch
                        </span>
                      )}
                    </div>
                    <p className="apk-text-muted mt-1 text-xs">{tagline}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {availablePlatforms.map((p) => (
                    <span
                      key={p}
                      className="apk-inset apk-text-secondary inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                    >
                      <PlatformIcon platform={p} className="h-3 w-3" />
                      {PLATFORM_MAP[p].shortLabel}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="apk-inset space-y-3 rounded-2xl p-4 text-xs lg:col-span-7">
              <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                <Layers className="h-3.5 w-3.5 text-emerald-400" />
                Release Source Summary
              </div>

              <div className="space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="apk-text-muted">Live GitHub Auto-Fetch</span>
                  <span className="font-bold text-cyan-400">
                    {syncEnabled && normalizedSyncRepo
                      ? normalizedSyncRepo
                      : "Disabled"}
                  </span>
                </div>
                {syncEnabled && normalizedSyncRepo && (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="apk-text-muted">Allowed Formats</span>
                      <span className="apk-text-primary font-mono text-[11px]">
                        {syncFormats.map(formatExtLabel).join(", ")}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="apk-text-muted">Keyword Filters</span>
                      <span className="apk-text-secondary font-mono text-[11px]">
                        {syncIncludeRaw.trim()
                          ? `Include: [${syncIncludeRaw.trim()}] `
                          : ""}
                        {syncExcludeRaw.trim()
                          ? `Exclude: [${syncExcludeRaw.trim()}]`
                          : !syncIncludeRaw.trim()
                            ? "All matching editions"
                            : ""}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex justify-between gap-2">
                  <span className="apk-text-muted">Manual Files Stored</span>
                  <span className="apk-text-primary font-bold">
                    {manualReleases.length}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="apk-text-muted">Download Proxy</span>
                  <code className="font-mono text-emerald-400">
                    /api/download (Login Required)
                  </code>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Footer Step Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setStepNotice(null);
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1));
              }}
              className="apk-inset apk-text-primary inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold hover:border-emerald-500"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Previous Step
            </button>
          ) : (
            <Link
              href="/studio"
              className="apk-inset apk-text-secondary inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
            >
              Cancel
            </Link>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-500"
            >
              <span>Continue to Step {step + 1}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePublish()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isEdit ? (
                <Save className="h-4 w-4" />
              ) : (
                <Rocket className="h-4 w-4" />
              )}
              {saving
                ? "Saving..."
                : isEdit
                  ? "Save App Changes"
                  : "Publish App Now"}
            </button>
          )}
        </div>
      </div>

      {step < 4 && (
        <div className="apk-inset flex flex-wrap items-center gap-2 rounded-2xl px-4 py-2.5 text-[11px]">
          {(step === 1 && step1Valid) ||
          (step === 2 && step2Valid) ||
          (step === 3 && step3Valid) ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Step {step} complete — ready to continue to Step {step + 1}.
            </span>
          ) : (
            <span className="apk-text-muted inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-amber-400" />
              {step === 1
                ? step1Issues[0]
                : step === 2
                  ? step2Issues[0]
                  : step3Issues[0]}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
