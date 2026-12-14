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
  Download,
  Eye,
  FileCode2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Package,
  Plus,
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
  PLATFORMS,
  PLATFORM_MAP,
  formatExtLabel,
} from "@/lib/platforms";
import type {
  ApkAppDTO,
  CpuArch,
  FileFormat,
  PlatformId,
} from "@/lib/types";

interface EditableRelease {
  id: string;
  version: string;
  platform: PlatformId;
  fileFormat: FileFormat;
  arch: CpuArch;
  fileName: string;
  fileSize: string;
  sha256: string;
  minOsVersion: string;
  changelog: string;
  isLatest: boolean;
  isPrerelease: boolean;
  downloadCount: number;
  downloadUrl: string;
}

interface GitHubReleaseListItem {
  tagName: string;
  name: string;
  prerelease: boolean;
  publishedAt: string;
  installableCount: number;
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
  "Developer Tools",
  "Utility",
  "Gaming",
  "Discord Bot",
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
    fileName: `app-v1.0.0${formatExtLabel(fmt)}`,
    fileSize: "—",
    sha256: "",
    minOsVersion: "",
    changelog: "",
    isLatest: true,
    isPrerelease: false,
    downloadCount: 0,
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

  // Step 1: Identity & Details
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

  // Step 2: Platforms & Visibility
  const [availablePlatforms, setAvailablePlatforms] = useState<PlatformId[]>([
    "android",
  ]);
  const [published, setPublished] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState(100);

  // Step 3: Releases & Smart GitHub Importer
  const [releases, setReleases] = useState<EditableRelease[]>([]);
  const [changelogPreviewIds, setChangelogPreviewIds] = useState<Set<string>>(
    () => new Set()
  );
  const [ghRepoInput, setGhRepoInput] = useState("");
  const [ghTagInput, setGhTagInput] = useState("");
  const [ghReleasesList, setGhReleasesList] = useState<GitHubReleaseListItem[]>(
    []
  );
  const [ghScannedBuilds, setGhScannedBuilds] = useState<EditableRelease[]>([]);
  const [ghSelectedIds, setGhSelectedIds] = useState<Set<string>>(
    () => new Set()
  );
  const [ghSkippedAssets, setGhSkippedAssets] = useState<string[]>([]);
  const [ghScanning, setGhScanning] = useState(false);

  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Load existing app when editing (/app/[slug]/edit)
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
        setGhRepoInput(found.githubUrl || "");
        setScreenshots(found.screenshots || []);
        setAvailablePlatforms(
          found.availablePlatforms.length > 0
            ? found.availablePlatforms
            : ["android"]
        );
        setPublished(found.published);
        setFeatured(found.featured);
        setSortOrder(found.sortOrder ?? 100);
        setReleases(
          found.releases.map((r) => ({
            id: r.id,
            version: r.version,
            platform: r.platform,
            fileFormat: r.fileFormat,
            arch: r.arch,
            fileName: r.fileName,
            fileSize: r.fileSize,
            sha256: r.sha256 || "",
            minOsVersion: r.minOsVersion || "",
            changelog: r.changelog || "",
            isLatest: r.isLatest,
            isPrerelease: r.isPrerelease,
            downloadCount: r.downloadCount,
            downloadUrl: r.downloadUrl || "",
          }))
        );
      })
      .catch(() => setSaveError("Could not load app data."))
      .finally(() => setLoadingApp(false));
  }, [isEdit, editSlug, authLoading, user]);

  // Keep GitHub importer repo prefilled from Step 1
  useEffect(() => {
    if (githubUrl.trim() && !ghRepoInput.trim()) {
      setGhRepoInput(githubUrl.trim());
    }
  }, [githubUrl, ghRepoInput]);

  // =========================================================================
  // STRICT PER-STEP VALIDATION GATES
  // =========================================================================
  const step1Issues = useMemo(() => {
    const errs: string[] = [];
    if (name.trim().length < 2) errs.push("App Name (at least 2 characters) is required.");
    if (tagline.trim().length < 5) errs.push("Short Tagline (at least 5 characters) is required.");
    if (!/^#[0-9a-fA-F]{6}$/.test(accent.trim())) errs.push("Accent colour must be a 6-digit hex code (e.g. #10b981).");
    if (icon.trim() && !isValidHttpUrl(icon)) errs.push("Icon URL must start with https:// or http://.");
    if (websiteUrl.trim() && !isValidHttpUrl(websiteUrl)) errs.push("Website URL must start with https:// or http://.");
    if (githubUrl.trim() && !isValidHttpUrl(githubUrl)) errs.push("GitHub Repo URL must start with https:// or http://.");
    return errs;
  }, [name, tagline, accent, icon, websiteUrl, githubUrl]);

  const step1Valid = step1Issues.length === 0;

  const step2Issues = useMemo(() => {
    const errs: string[] = [];
    if (availablePlatforms.length === 0) {
      errs.push("Select at least 1 supported OS platform (Android, Windows, macOS, Linux, iOS, or Other).");
    }
    return errs;
  }, [availablePlatforms]);

  const step2Valid = step1Valid && step2Issues.length === 0;

  const step3Issues = useMemo(() => {
    const errs: string[] = [];
    if (releases.length === 0) {
      errs.push("Add or import at least 1 downloadable release file (APK, EXE, DMG, IPA, etc.).");
    } else {
      releases.forEach((r, idx) => {
        if (!r.version.trim()) errs.push(`File #${idx + 1} is missing a Version.`);
        if (!r.fileName.trim()) errs.push(`File #${idx + 1} is missing a File Name.`);
        if (!isValidHttpUrl(r.downloadUrl)) {
          errs.push(`File #${idx + 1} (${r.fileName || "unnamed"}) needs a valid https:// Download URL.`);
        }
      });
    }
    return errs;
  }, [releases]);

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
      if (maxUnlockedStep === 1) {
        setStepNotice(step1Issues[0] || "Complete Step 1 before continuing.");
      } else if (maxUnlockedStep === 2) {
        setStepNotice(step2Issues[0] || "Complete Step 2 before continuing.");
      } else if (maxUnlockedStep === 3) {
        setStepNotice(step3Issues[0] || "Complete Step 3 before continuing.");
      }
      return;
    }
    setStep(target);
  }

  function handleNext() {
    setStepNotice(null);
    if (step === 1) {
      if (!step1Valid) {
        setStepNotice(step1Issues[0]);
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!step2Valid) {
        setStepNotice(step2Issues[0]);
        return;
      }
      setStep(3);
    } else if (step === 3) {
      if (!step3Valid) {
        setStepNotice(step3Issues[0]);
        return;
      }
      setStep(4);
    }
  }

  function togglePlatform(plat: PlatformId) {
    setAvailablePlatforms((prev) =>
      prev.includes(plat) ? prev.filter((p) => p !== plat) : [...prev, plat]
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

  function updateRelease(idx: number, patch: Partial<EditableRelease>) {
    setReleases((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  }

  function toggleChangelogPreview(id: string) {
    setChangelogPreviewIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function scanGitHubRelease(tagOverride?: string) {
    const repo = (ghRepoInput || githubUrl).trim();
    if (!repo) {
      setStepNotice("Enter a GitHub repository (e.g. sse-web/sse-vault) first.");
      return;
    }
    setGhScanning(true);
    setStepNotice(null);
    try {
      const qs = new URLSearchParams({ repo });
      const chosenTag = tagOverride !== undefined ? tagOverride : ghTagInput;
      if (chosenTag.trim()) qs.set("tag", chosenTag.trim());

      const res = await fetch(`/api/admin/github-release?${qs.toString()}`, {
        cache: "no-store",
        credentials: "include",
      });
      const j = await res.json();
      if (!res.ok) {
        setStepNotice(j.error || "Could not scan GitHub release.");
        return;
      }
      const foundBuilds = ((j.builds || []) as EditableRelease[]).map((b) => ({
        ...b,
        sha256: b.sha256 || "",
        minOsVersion: b.minOsVersion || "",
      }));
      setGhReleasesList((j.availableReleases || []) as GitHubReleaseListItem[]);
      setGhTagInput(String(j.tagName || ""));
      setGhScannedBuilds(foundBuilds);
      setGhSkippedAssets((j.skippedAssets || []) as string[]);
      // Auto-select builds matching the platforms chosen in Step 2 (or all if none match)
      const matchingIds = foundBuilds
        .filter((b) => availablePlatforms.includes(b.platform))
        .map((b) => b.id);
      setGhSelectedIds(
        new Set(matchingIds.length > 0 ? matchingIds : foundBuilds.map((b) => b.id))
      );
      if (foundBuilds.length === 0) {
        setStepNotice(
          `No installable APK/EXE/DMG/IPA/Linux files found in ${j.tagName}.`
        );
      }
    } catch {
      setStepNotice("Network error reaching GitHub release importer.");
    } finally {
      setGhScanning(false);
    }
  }

  function applySelectedGitHubBuilds() {
    const picked = ghScannedBuilds.filter((b) => ghSelectedIds.has(b.id));
    if (picked.length === 0) {
      setStepNotice("Check at least 1 asset to import.");
      return;
    }
    setReleases((prev) => {
      const existingUrls = new Set(prev.map((r) => r.downloadUrl.trim()));
      const fresh = picked.filter((b) => !existingUrls.has(b.downloadUrl.trim()));
      return [...fresh, ...prev];
    });
    const nextPlats = Array.from(
      new Set([...availablePlatforms, ...picked.map((b) => b.platform)])
    );
    setAvailablePlatforms(nextPlats);
    setGhScannedBuilds([]);
    setGhSelectedIds(new Set());
    setStepNotice(null);
  }

  async function handlePublish() {
    if (!step3Valid) {
      setSaveError("Please complete all required steps before publishing.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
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
          githubUrl: githubUrl.trim(),
          screenshots,
          availablePlatforms,
          releases: releases.map((r) => ({
            ...r,
            sha256: r.sha256.trim() || null,
            minOsVersion: r.minOsVersion.trim() || null,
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
      title: "Files & Releases",
      subtitle: "Import or Add URLs",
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
      {/* Header */}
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

      {/* Interactive Locked 4-Step Progress Bar */}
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
                      ? "border-emerald-500/35 bg-emerald-500/8 hover:border-emerald-500/60"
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

      {/* Inline Validation / Error Banner */}
      {(stepNotice || saveError) && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs font-semibold text-rose-400">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{saveError || stepNotice}</span>
        </div>
      )}

      {/* ==================== STEP 1: APP IDENTITY & DETAILS ==================== */}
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
              Complete the required fields (*) to unlock Step 2.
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
                placeholder="e.g. SSE Vault"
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
                placeholder="sse-vault"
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
                placeholder="Security"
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
              Short Tagline * (shown on Storefront cards)
            </label>
            <input
              maxLength={160}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Encrypted password manager, TOTP authenticator & Android Autofill."
              className="apk-input w-full rounded-xl px-3.5 py-2.5 text-xs"
            />
          </div>

          {/* Markdown Description with Live Shiki Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="apk-text-secondary text-xs font-bold">
                Full Description (Supports Markdown &amp; Shiki Code Blocks)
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
                placeholder="Write a detailed overview using Markdown headings, bullet lists, or ```bash code blocks..."
                className="apk-input w-full resize-y rounded-2xl px-3.5 py-2.5 font-mono text-xs leading-relaxed"
              />
            ) : (
              <div className="apk-inset min-h-28 rounded-2xl p-4">
                <MarkdownViewer
                  content={description}
                  emptyText="Nothing written yet — switch to Write to enter a Markdown description."
                />
              </div>
            )}
          </div>

          {/* Icon + Accent Picker */}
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
                placeholder="Or paste raw <svg viewBox='0 0 24 24'>...</svg> markup (optional)"
                className="apk-input w-full rounded-xl px-3 py-2 font-mono text-[11px]"
              />
            </div>
          </div>

          {/* Website, GitHub & Screenshots */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="apk-text-secondary mb-1.5 block text-xs font-bold">
                Official Website URL (optional)
              </label>
              <input
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://sse-vault-app.vercel.app"
                className="apk-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="apk-text-secondary mb-1.5 block text-xs font-bold">
                GitHub Repository URL (optional — pre-fills Step 3 Importer)
              </label>
              <input
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/sse-web/sse-vault"
                className="apk-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="apk-text-secondary flex items-center gap-1.5 text-xs font-bold">
              <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
              App Screenshots (optional, up to 6 image URLs)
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

      {/* ==================== STEP 2: SUPPORTED PLATFORMS ==================== */}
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

      {/* ==================== STEP 3: FILES & SMART GITHUB IMPORTER ==================== */}
      {step === 3 && (
        <section className="apk-card space-y-5 rounded-3xl p-5 sm:p-6">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              Step 3 of 4
            </div>
            <h2 className="apk-text-primary mt-0.5 text-lg font-black">
              Release Files &amp; Smart GitHub Asset Importer
            </h2>
            <p className="apk-text-muted mt-0.5 text-xs">
              Add at least 1 valid downloadable build (APK, EXE, DMG, AppImage,
              IPA, ZIP) to unlock Step 4. Downloads are proxied securely via{" "}
              <code>/api/download</code>.
            </p>
          </div>

          {/* Filtered GitHub Release Importer */}
          <div className="apk-inset space-y-3 rounded-2xl border-sky-500/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="apk-text-primary flex items-center gap-2 text-xs font-extrabold">
                <Sparkles className="h-4 w-4 text-sky-400" />
                Smart GitHub Releases Importer (Auto-filters APK, EXE, IPA, DMG, Linux)
              </div>
              <span className="apk-text-muted text-[10px]">
                Ignores .blockmap, .yml, .sha256 &amp; junk files automatically
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                value={ghRepoInput}
                onChange={(e) => setGhRepoInput(e.target.value)}
                placeholder="owner/repo (e.g. sse-web/sse-vault)"
                className="apk-input rounded-xl px-3 py-2 font-mono text-xs sm:col-span-6"
              />
              {ghReleasesList.length > 0 ? (
                <div className="sm:col-span-3">
                  <CustomSelect
                    value={ghTagInput}
                    onChange={(nextTag) => {
                      setGhTagInput(nextTag);
                      void scanGitHubRelease(nextTag);
                    }}
                    options={ghReleasesList.map((r) => ({
                      value: r.tagName,
                      label: `${r.tagName} (${r.installableCount} files)`,
                    }))}
                  />
                </div>
              ) : (
                <input
                  value={ghTagInput}
                  onChange={(e) => setGhTagInput(e.target.value)}
                  placeholder="Tag (blank = latest)"
                  className="apk-input rounded-xl px-3 py-2 font-mono text-xs sm:col-span-3"
                />
              )}
              <button
                type="button"
                disabled={ghScanning}
                onClick={() => void scanGitHubRelease()}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-500 disabled:opacity-45 sm:col-span-3"
              >
                {ghScanning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {ghScanning ? "Scanning..." : "Scan Assets"}
              </button>
            </div>

            {/* Selective Asset Picker */}
            {ghScannedBuilds.length > 0 && (
              <div className="apk-card space-y-3 rounded-2xl p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="apk-text-primary font-extrabold">
                    Pick Installable Assets to Import ({ghSelectedIds.size}/
                    {ghScannedBuilds.length} selected)
                  </span>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() =>
                        setGhSelectedIds(
                          new Set(ghScannedBuilds.map((b) => b.id))
                        )
                      }
                      className="apk-inset apk-text-secondary cursor-pointer rounded-lg px-2 py-1 hover:text-emerald-400"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGhSelectedIds(
                          new Set(
                            ghScannedBuilds
                              .filter((b) => b.fileFormat === "apk")
                              .map((b) => b.id)
                          )
                        )
                      }
                      className="apk-inset apk-text-secondary cursor-pointer rounded-lg px-2 py-1 hover:text-emerald-400"
                    >
                      Only .apk
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGhSelectedIds(
                          new Set(
                            ghScannedBuilds
                              .filter((b) =>
                                availablePlatforms.includes(b.platform)
                              )
                              .map((b) => b.id)
                          )
                        )
                      }
                      className="apk-inset apk-text-secondary cursor-pointer rounded-lg px-2 py-1 hover:text-emerald-400"
                    >
                      Match Step 2 OS
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {ghScannedBuilds.map((b) => {
                    const checked = ghSelectedIds.has(b.id);
                    return (
                      <label
                        key={b.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                          checked
                            ? "border-emerald-500/45 bg-emerald-500/10"
                            : "apk-inset opacity-75"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setGhSelectedIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(b.id)) next.delete(b.id);
                                else next.add(b.id);
                                return next;
                              })
                            }
                            className="h-4 w-4 shrink-0 accent-emerald-500"
                          />
                          <PlatformIcon
                            platform={b.platform}
                            className="h-4 w-4 shrink-0 text-emerald-400"
                          />
                          <span className="apk-text-primary truncate font-mono text-[11px] font-bold">
                            {b.fileName}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px]">
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-400">
                            {formatExtLabel(b.fileFormat)}
                          </span>
                          <span className="apk-text-muted">{b.fileSize}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>

                {ghSkippedAssets.length > 0 && (
                  <p className="apk-text-muted text-[10px]">
                    Filtered out {ghSkippedAssets.length} non-installable file(s):{" "}
                    {ghSkippedAssets.slice(0, 4).join(", ")}
                    {ghSkippedAssets.length > 4 ? "..." : ""}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setGhScannedBuilds([])}
                    className="apk-inset apk-text-secondary cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    disabled={ghSelectedIds.size === 0}
                    onClick={applySelectedGitHubBuilds}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-45"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Import {ghSelectedIds.size} Selected File
                    {ghSelectedIds.size === 1 ? "" : "s"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Manual Build Cards */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="apk-text-primary text-xs font-extrabold uppercase tracking-wider">
              Configured Download Files ({releases.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availablePlatforms.slice(0, 4).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() =>
                    setReleases((prev) => [...prev, createEmptyRelease(plat)])
                  }
                  className="apk-inset apk-text-primary inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold hover:border-emerald-500"
                >
                  <Plus className="h-3 w-3 text-emerald-400" />
                  Add {PLATFORM_MAP[plat].shortLabel} File
                </button>
              ))}
            </div>
          </div>

          {releases.length === 0 ? (
            <div className="apk-inset rounded-2xl border-dashed p-8 text-center">
              <Package className="mx-auto h-8 w-8 text-emerald-400" />
              <div className="apk-text-primary mt-2 text-xs font-extrabold">
                No downloadable files added yet
              </div>
              <p className="apk-text-muted mt-1 text-[11px]">
                Use the Smart GitHub Importer above or click an &ldquo;Add
                File&rdquo; button to attach an APK, EXE, DMG, AppImage, or IPA.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {releases.map((rel, idx) => {
                const isPreview = changelogPreviewIds.has(rel.id);
                const validUrl = isValidHttpUrl(rel.downloadUrl);
                return (
                  <div
                    key={rel.id}
                    className={`apk-inset space-y-3 rounded-2xl p-4 ${
                      !validUrl ? "border-amber-500/40" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="apk-text-primary inline-flex items-center gap-2 text-xs font-extrabold">
                        <PlatformIcon
                          platform={rel.platform}
                          className="h-4 w-4 text-emerald-400"
                        />
                        File #{idx + 1} · {PLATFORM_MAP[rel.platform].label} (
                        {formatExtLabel(rel.fileFormat)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setReleases((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="cursor-pointer rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          OS Platform
                        </label>
                        <CustomSelect
                          value={rel.platform}
                          onChange={(v) =>
                            updateRelease(idx, { platform: v as PlatformId })
                          }
                          options={platformSelectOptions}
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          File Format
                        </label>
                        <CustomSelect
                          value={rel.fileFormat}
                          onChange={(v) =>
                            updateRelease(idx, { fileFormat: v as FileFormat })
                          }
                          options={ALL_FILE_FORMATS}
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          Architecture
                        </label>
                        <CustomSelect
                          value={rel.arch}
                          onChange={(v) =>
                            updateRelease(idx, { arch: v as CpuArch })
                          }
                          options={ALL_ARCHS}
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          Version *
                        </label>
                        <input
                          value={rel.version}
                          onChange={(e) =>
                            updateRelease(idx, { version: e.target.value })
                          }
                          placeholder="1.0.0"
                          className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          File Name *
                        </label>
                        <input
                          value={rel.fileName}
                          onChange={(e) =>
                            updateRelease(idx, { fileName: e.target.value })
                          }
                          placeholder="sse-vault-v3.0.0.apk"
                          className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          File Size
                        </label>
                        <input
                          value={rel.fileSize}
                          onChange={(e) =>
                            updateRelease(idx, { fileSize: e.target.value })
                          }
                          placeholder="42.8 MB"
                          className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                          Min OS Requirement
                        </label>
                        <input
                          value={rel.minOsVersion}
                          onChange={(e) =>
                            updateRelease(idx, { minOsVersion: e.target.value })
                          }
                          placeholder="Android 10+ / Windows 10+"
                          className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                        Upstream File URL * (Proxied through /api/download)
                      </label>
                      <input
                        value={rel.downloadUrl}
                        onChange={(e) =>
                          updateRelease(idx, { downloadUrl: e.target.value })
                        }
                        placeholder="https://github.com/.../releases/download/v1.0.0/app.apk"
                        className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center">
                      <input
                        value={rel.sha256}
                        onChange={(e) =>
                          updateRelease(idx, { sha256: e.target.value })
                        }
                        placeholder="Optional SHA-256 checksum"
                        className="apk-input rounded-xl px-3 py-2 font-mono text-xs sm:col-span-7"
                      />
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold sm:col-span-5">
                        <label className="apk-text-secondary flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={rel.isLatest}
                            onChange={(e) =>
                              updateRelease(idx, { isLatest: e.target.checked })
                            }
                            className="h-3.5 w-3.5 accent-emerald-500"
                          />
                          Latest
                        </label>
                        <label className="apk-text-secondary flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={rel.isPrerelease}
                            onChange={(e) =>
                              updateRelease(idx, {
                                isPrerelease: e.target.checked,
                              })
                            }
                            className="h-3.5 w-3.5 accent-amber-500"
                          />
                          Pre-release
                        </label>
                      </div>
                    </div>

                    {/* Changelog Markdown Editor + Live Shiki Preview Toggle */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="apk-text-muted text-[10px] font-bold uppercase">
                          Release Changelog (Markdown + Shiki Code Support)
                        </label>
                        <button
                          type="button"
                          onClick={() => toggleChangelogPreview(rel.id)}
                          className="apk-card apk-text-secondary inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold hover:text-emerald-400"
                        >
                          {isPreview ? (
                            <>
                              <FileCode2 className="h-3 w-3" />
                              Edit Markdown
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3 text-emerald-400" />
                              Preview with Shiki
                            </>
                          )}
                        </button>
                      </div>

                      {isPreview ? (
                        <div className="apk-card rounded-xl p-3.5">
                          <MarkdownViewer content={rel.changelog} />
                        </div>
                      ) : (
                        <textarea
                          rows={4}
                          value={rel.changelog}
                          onChange={(e) =>
                            updateRelease(idx, { changelog: e.target.value })
                          }
                          placeholder={"### Added\n- **New Feature**: description..."}
                          className="apk-input w-full resize-y rounded-xl px-3 py-2 font-mono text-xs leading-relaxed"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== STEP 4: LIVE PREVIEW & PUBLISH ==================== */}
      {step === 4 && (
        <section className="apk-card space-y-5 rounded-3xl border-emerald-500/35 p-5 sm:p-6">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              Step 4 of 4 — Ready to Launch
            </div>
            <h2 className="apk-text-primary mt-0.5 text-lg font-black">
              Live Preview &amp; Publish Confirmation
            </h2>
            <p className="apk-text-muted mt-0.5 text-xs">
              Verify how your app card, files, and Shiki-formatted release notes
              appear before publishing.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Storefront Card Preview */}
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

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="apk-text-muted">Visibility</span>
                  <span className="font-bold text-emerald-400">
                    {published ? "Public Storefront" : "Hidden Draft"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="apk-text-muted">Download Proxy</span>
                  <code className="font-mono text-[11px] text-cyan-400">
                    /api/download
                  </code>
                </div>
                <div className="flex justify-between">
                  <span className="apk-text-muted">Total Builds</span>
                  <span className="apk-text-primary font-bold">
                    {releases.length} file{releases.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            </div>

            {/* Builds Summary & Rendered Markdown Preview */}
            <div className="space-y-4 lg:col-span-7">
              <div className="apk-inset space-y-2 rounded-2xl p-4">
                <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                  <Layers className="h-3.5 w-3.5 text-emerald-400" />
                  Files Included ({releases.length})
                </div>
                <div className="space-y-1.5">
                  {releases.map((r) => (
                    <div
                      key={r.id}
                      className="apk-card flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <PlatformIcon
                          platform={r.platform}
                          className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                        />
                        <span className="apk-text-primary truncate font-mono text-[11px] font-bold">
                          {r.fileName}
                        </span>
                      </span>
                      <span className="apk-text-muted shrink-0 font-mono text-[10px]">
                        v{r.version} · {r.fileSize}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {releases[0]?.changelog && (
                <div className="apk-inset space-y-2 rounded-2xl p-4">
                  <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                    Rendered Release Notes Preview (Shiki)
                  </div>
                  <MarkdownViewer content={releases[0].changelog} />
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Footer Navigation Controls */}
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

      {/* Checklist Helper when current step is incomplete */}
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
