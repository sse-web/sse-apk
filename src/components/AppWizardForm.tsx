"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Building2,
  Calendar,
  Wand2,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  Filter,
  FlaskConical,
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
  Upload,
  X,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { CustomSelect } from "@/components/CustomSelect";
import { DeprecationRulePicker } from "@/components/DeprecationRulePicker";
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
  DeveloperOrgDTO,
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
  isDeprecated: boolean;
  deprecationReason: string;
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
  "#0284c7",
  "#6366f1",
  "#8b5cf6",
  "#d97706",
  "#e11d48",
  "#ec4899",
  "#16a34a",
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

function isValidIconValue(val: string): boolean {
  const s = val.trim();
  if (!s) return true;
  if (isValidHttpUrl(s)) return true;
  return (
    /^data:image\/(png|webp|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(s) &&
    s.length <= 350_000
  );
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
    isLatest: false,
    isPrerelease: false,
    isDeprecated: false,
    deprecationReason: "",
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
  const [logoMode, setLogoMode] = useState<"upload" | "url" | "svg">("upload");
  const [logoMeta, setLogoMeta] = useState<string | null>(null);
  const [processingLogo, setProcessingLogo] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [screenshotInput, setScreenshotInput] = useState("");
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [whatsNew, setWhatsNew] = useState("");
  const [packageName, setPackageName] = useState("");
  const [minAndroidVersion, setMinAndroidVersion] = useState("Android 8.0+");
  const [contentRating, setContentRating] = useState("Everyone");
  const [releasedAt, setReleasedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [tagsInput, setTagsInput] = useState("");
  const [recommended, setRecommended] = useState(false);

  // Locked Developer Organization state
  const [userOrg, setUserOrg] = useState<DeveloperOrgDTO | null>(null);
  const [orgLoaded, setOrgLoaded] = useState(false);
  const [lockedDeveloperName, setLockedDeveloperName] = useState("SSE Developers Labs");
  const [lockedOrgSlug, setLockedOrgSlug] = useState("sse-developers-labs");

  // Auto-Fetch Schema & What's New helpers
  const [schemaRepoInput, setSchemaRepoInput] = useState("");
  const [fetchingSchema, setFetchingSchema] = useState(false);
  const [fetchingWhatsNew, setFetchingWhatsNew] = useState<"release" | "ai" | null>(null);
  const [whatsNewNotice, setWhatsNewNotice] = useState<string | null>(null);
  const [uploadingShot, setUploadingShot] = useState(false);

  // Step 2: Platforms & Storefront Visibility
  const [availablePlatforms, setAvailablePlatforms] = useState<PlatformId[]>([
    "android",
  ]);
  const [published, setPublished] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState(100);

  // Step 3A: Live GitHub Releases Auto-Fetch
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [syncRepo, setSyncRepo] = useState("");
  const [syncIncludeRaw, setSyncIncludeRaw] = useState("");
  const [syncExcludeRaw, setSyncExcludeRaw] = useState("");
  const [syncFormats, setSyncFormats] = useState<FileFormat[]>([
    ...DEFAULT_SYNC_FORMATS,
  ]);
  const [syncPrereleases, setSyncPrereleases] = useState(true);
  const [syncMaxReleases, setSyncMaxReleases] = useState(0);
  const [testingSync, setTestingSync] = useState(false);
  const [syncPreview, setSyncPreview] = useState<LivePreviewResult | null>(null);

  // Step 3B: Deprecated Versions / Build Blocking Controls
  const [deprecatedVersions, setDeprecatedVersions] = useState<string[]>([]);
  const [existingVersions, setExistingVersions] = useState<string[]>([]);
  const [deprecatedReleaseIds, setDeprecatedReleaseIds] = useState<string[]>([]);
  const [deprecationReasons, setDeprecationReasons] = useState<
    Record<string, string>
  >({});

  // Step 3C: Manual Release Files + Deduplicated Version Notes
  const [manualReleases, setManualReleases] = useState<EditableRelease[]>([]);
  const [releaseNotes, setReleaseNotes] = useState<Record<string, string>>({});
  const [noteVersionDraft, setNoteVersionDraft] = useState("1.0.0");
  const [notePreview, setNotePreview] = useState(false);

  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Load signed-in user's Developer Organization
  useEffect(() => {
    if (authLoading || !user) return;
    fetch("/api/studio/organization", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const org = (d?.organization || null) as DeveloperOrgDTO | null;
        setUserOrg(org);
        if (org && !isEdit) {
          setLockedDeveloperName(org.name);
          setLockedOrgSlug(org.slug);
        } else if (!isEdit && d?.defaultOrg) {
          setLockedDeveloperName(d.defaultOrg.name);
          setLockedOrgSlug(d.defaultOrg.slug);
        }
      })
      .finally(() => setOrgLoaded(true));
  }, [authLoading, user, isEdit]);

  // Load existing app when editing
  useEffect(() => {
    if (!isEdit || !editSlug || authLoading || !user) return;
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
        if (found.icon?.startsWith("data:image/")) {
          setLogoMode("upload");
          const kb = Math.round((found.icon.length * 3) / 4 / 1024);
          setLogoMeta(`Saved PNG logo (~${kb} KB)`);
        } else if (found.icon) {
          setLogoMode("url");
        } else if (found.iconSvg) {
          setLogoMode("svg");
        } else {
          setLogoMode("upload");
        }
        setWebsiteUrl(found.websiteUrl || "");
        setGithubUrl(found.githubUrl || "");
        setScreenshots(found.screenshots || []);
        setWhatsNew(found.whatsNew || "");
        setPackageName(found.packageName || "");
        setMinAndroidVersion(found.minAndroidVersion || "Android 8.0+");
        setContentRating(found.contentRating || "Everyone");
        setReleasedAt(found.releasedAt || (found.createdAt ? found.createdAt.slice(0, 10) : new Date().toISOString().slice(0, 10)));
        setTagsInput((found.tags || []).join(", "));
        setRecommended(Boolean(found.recommended));
        setLockedDeveloperName(found.developerName || "SSE Developers Labs");
        setLockedOrgSlug(found.organizationSlug || "sse-developers-labs");
        setAvailablePlatforms(
          found.availablePlatforms.length > 0
            ? found.availablePlatforms
            : ["android"]
        );
        setPublished(found.published);
        setFeatured(found.featured);
        setSortOrder(found.sortOrder ?? 100);
        setReleaseNotes(found.releaseNotes || {});
        setDeprecatedVersions(found.deprecatedVersions || []);
        setExistingVersions(Array.from(new Set(found.releases.map((r) => r.version).filter(Boolean))));
        setDeprecatedReleaseIds(found.deprecatedReleaseIds || []);
        setDeprecationReasons(found.deprecationReasons || {});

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
          setSyncPrereleases(found.githubSync.includePrereleases !== false);
          setSyncMaxReleases(typeof found.githubSync.maxReleases === "number" ? found.githubSync.maxReleases : 0);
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
            isDeprecated: Boolean(r.isDeprecated),
            deprecationReason: r.deprecationReason || "",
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
    if (icon.trim() && !isValidIconValue(icon))
      errs.push("Logo must be a valid https:// image URL or an uploaded PNG/WebP/JPG.");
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

  const parsedDeprecatedVersions = deprecatedVersions;

  const availableVersionsForPicker = useMemo(() => {
    const set = new Set<string>(existingVersions);
    for (const r of manualReleases) {
      if (r.version.trim()) set.add(r.version.trim().replace(/^v/i, ""));
    }
    if (syncPreview?.builds) {
      for (const b of syncPreview.builds) {
        if (b.version.trim()) set.add(b.version.trim().replace(/^v/i, ""));
      }
    }
    return Array.from(set);
  }, [existingVersions, manualReleases, syncPreview]);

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
    if (screenshots.length >= 8) {
      setStepNotice("Maximum 6 screenshots allowed.");
      return;
    }
    if (!screenshots.includes(clean)) {
      setScreenshots((prev) => [...prev, clean]);
    }
    setScreenshotInput("");
    setStepNotice(null);
  }

  async function handleLogoFileChange(file: File | null) {
    if (!file) return;
    if (!/^image\/(png|webp|jpeg|jpg)$/i.test(file.type)) {
      setStepNotice("Please upload a PNG, WebP, or JPG logo image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStepNotice("Logo file is too large (max 5 MB before optimization).");
      return;
    }
    setProcessingLogo(true);
    setStepNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.onload = () => {
          const img = new window.Image();
          img.onerror = () => reject(new Error("Invalid image file."));
          img.onload = () => {
            const maxDim = 256;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              reject(new Error("Canvas unavailable."));
              return;
            }
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const png = canvas.toDataURL("image/png");
            resolve(png);
          };
          img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
      });

      if (dataUrl.length > 345_000) {
        setStepNotice(
          "Optimized PNG is still too large. Please use a simpler or smaller PNG logo."
        );
        return;
      }

      setIcon(dataUrl);
      setIconSvg("");
      const kb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
      setLogoMeta(`${file.name} · PNG (${kb} KB)`);
    } catch {
      setStepNotice("Could not process that PNG logo file.");
    } finally {
      setProcessingLogo(false);
    }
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

  async function handleAutoFetchSchema() {
    const repo = normalizeRepoText(schemaRepoInput || githubUrl || syncRepo);
    if (!repo) {
      setStepNotice("Enter a GitHub repository (e.g. sse-web/focusflow) to auto-fetch schema.");
      return;
    }
    setFetchingSchema(true);
    setStepNotice(null);
    try {
      const res = await fetch("/api/admin/fetch-app-schema", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo }),
      });
      const j = await res.json();
      if (!res.ok) {
        setStepNotice(j.error || "Could not auto-fetch app schema from GitHub.");
        return;
      }
      const s = j.schema || {};
      if (s.name) setName(s.name);
      if (s.slug && !isEdit) setSlug(s.slug);
      if (s.tagline) setTagline(s.tagline);
      if (s.description) setDescription(s.description);
      if (s.category) setCategory(s.category);
      if (s.packageName) setPackageName(s.packageName);
      if (s.minAndroidVersion) setMinAndroidVersion(s.minAndroidVersion);
      if (s.contentRating) setContentRating(s.contentRating);
      if (s.releasedAt) setReleasedAt(s.releasedAt);
      if (s.websiteUrl) setWebsiteUrl(s.websiteUrl);
      if (s.githubUrl) setGithubUrl(s.githubUrl);
      if (s.githubSyncRepo) {
        setSyncEnabled(true);
        setSyncRepo(s.githubSyncRepo);
      }
      if (s.icon) {
        setIcon(s.icon);
        setLogoMode("url");
      }
      if (Array.isArray(s.tags) && s.tags.length > 0) {
        setTagsInput(s.tags.join(", "));
      }
      if (s.whatsNew) {
        setWhatsNew(s.whatsNew);
        setWhatsNewNotice(
          s.latestVersion
            ? `Auto-filled What's New from latest release v${s.latestVersion}.`
            : "Auto-filled What's New from latest release."
        );
      }
      if (Array.isArray(s.availablePlatforms) && s.availablePlatforms.length > 0) {
        setAvailablePlatforms(s.availablePlatforms);
      }
      setStepNotice(
        `Auto-fetched schema from ${j.repo} (${j.source})${
          s.latestVersion ? ` · Latest release v${s.latestVersion}` : ""
        }.`
      );
    } catch {
      setStepNotice("Network error while auto-fetching app schema.");
    } finally {
      setFetchingSchema(false);
    }
  }

  async function handleGenerateWhatsNew(genMode: "release" | "ai") {
    setFetchingWhatsNew(genMode);
    setWhatsNewNotice(null);
    try {
      const repo = normalizeRepoText(syncRepo || githubUrl || schemaRepoInput);
      const res = await fetch("/api/admin/generate-whats-new", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: genMode,
          appName: name || "App",
          repo,
          releaseNotes,
          releases: manualReleases,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setWhatsNewNotice(j.error || "Could not fetch latest release notes.");
        return;
      }
      if (j.whatsNew) {
        setWhatsNew(j.whatsNew);
        setWhatsNewNotice(
          genMode === "ai"
            ? `Generated with AI from latest release v${j.version || "latest"}.`
            : `Fetched from most recent release v${j.version || "latest"}.`
        );
      }
    } catch {
      setWhatsNewNotice("Network error fetching release notes.");
    } finally {
      setFetchingWhatsNew(null);
    }
  }

  async function handleScreenshotFileUpload(file: File | null) {
    if (!file) return;
    if (screenshots.length >= 8) {
      setStepNotice("You can upload up to 8 screenshots.");
      return;
    }
    setUploadingShot(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        const objUrl = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(objUrl);
          const maxDim = 1080;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) return reject(new Error("Canvas unavailable"));
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/webp", 0.82));
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          reject(new Error("Invalid image"));
        };
        img.src = objUrl;
      });
      setScreenshots((prev) => [...prev, dataUrl].slice(0, 8));
    } catch {
      setStepNotice("Could not process screenshot image.");
    } finally {
      setUploadingShot(false);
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
          whatsNew: whatsNew.trim(),
          packageName: packageName.trim(),
          minAndroidVersion: minAndroidVersion.trim(),
          contentRating: contentRating.trim() || "Everyone",
          releasedAt: releasedAt.trim(),
          tags: parseKeywords(tagsInput),
          recommended: Boolean(recommended),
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
          deprecatedVersions: parsedDeprecatedVersions,
          deprecatedReleaseIds,
          deprecationReasons,
          availablePlatforms,
          releases: manualReleases.map((r) => ({
            ...r,
            sha256: r.sha256.trim() || null,
            minOsVersion: r.minOsVersion.trim() || null,
            deprecationReason: r.isDeprecated
              ? r.deprecationReason.trim() || null
              : null,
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

  if (!user) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <Lock className="apk-accent-emerald mx-auto h-9 w-9" />
        <h1 className="apk-text-primary text-lg font-black">
          Sign In Required
        </h1>
        <p className="apk-text-muted text-xs">
          Sign in with your SSE Account to submit or edit apps in SSE Studio.
        </p>
        <Link
          href="/sign-in?next=%2Fstudio"
          className="apk-btn-primary inline-block rounded-xl px-5 py-2.5 text-xs font-extrabold"
        >
          Sign In with SSE Accounts
        </Link>
      </div>
    );
  }

  if (orgLoaded && !user.isAdmin && !userOrg && !isEdit) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <Building2 className="apk-accent-emerald mx-auto h-9 w-9" />
        <h1 className="apk-text-primary text-lg font-black">
          Developer Organization Required
        </h1>
        <p className="apk-text-secondary text-xs">
          Set up your Developer Organization in Studio first. It will be locked
          as the Developer Name on every app you publish.
        </p>
        <Link
          href="/studio"
          className="apk-btn-primary inline-block rounded-xl px-5 py-2.5 text-xs font-extrabold"
        >
          Set Up Organization in Studio
        </Link>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <AlertTriangle className="apk-accent-amber mx-auto h-9 w-9" />
        <h1 className="apk-text-primary text-lg font-black">App Not Found</h1>
        <Link
          href="/studio"
          className="apk-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold"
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
      title: "Releases & Rules",
      subtitle: "Sync, Pre-rel, Deprecate",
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

  const manualDeprecatedCount = manualReleases.filter((r) => r.isDeprecated).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/studio"
            className="apk-accent-emerald inline-flex items-center gap-1.5 text-xs font-bold hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Publisher Studio
          </Link>
          <h1 className="apk-text-primary mt-1 text-2xl font-black tracking-tight sm:text-3xl">
            {isEdit ? `Edit App · ${name || editSlug}` : "Add New App"}
          </h1>
        </div>
        <div className="apk-inset apk-text-secondary rounded-xl px-3 py-1.5 font-mono text-[11px] font-bold">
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
                    ? "apk-pill-active"
                    : s.done
                      ? "apk-badge-latest cursor-pointer"
                      : s.locked
                        ? "apk-inset cursor-not-allowed opacity-50"
                        : "apk-inset cursor-pointer hover:border-emerald-500/45"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                    s.done
                      ? "bg-emerald-600 text-white"
                      : active
                        ? "bg-emerald-600 text-white"
                        : "apk-badge-previous"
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
        <div className="apk-deprecated-card flex items-start gap-2 rounded-2xl p-4 text-xs font-semibold">
          <AlertTriangle className="apk-accent-rose mt-0.5 h-4 w-4 shrink-0" />
          <span className="apk-accent-rose">{saveError || stepNotice}</span>
        </div>
      )}

      {/* ==================== STEP 1: IDENTITY ==================== */}
      {step === 1 && (
        <section className="apk-card space-y-5 rounded-3xl p-5 sm:p-6">
          <div>
            <div className="apk-accent-emerald text-[10px] font-extrabold uppercase tracking-wider">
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

          {/* Auto-Fetch App Schema from GitHub */}
          <div className="apk-inset space-y-2.5 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="apk-text-primary inline-flex items-center gap-1.5 text-xs font-extrabold">
                <Sparkles className="apk-accent-cyan h-3.5 w-3.5" />
                Auto-Fetch App Schema from GitHub
              </div>
              <span className="apk-text-muted text-[10px] font-semibold">
                Reads sse-store.json, app.json, package.json &amp; latest release
              </span>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={schemaRepoInput}
                onChange={(e) => setSchemaRepoInput(e.target.value)}
                placeholder="owner/repo or https://github.com/sse-web/focusflow"
                className="apk-input flex-1 rounded-xl px-3.5 py-2 font-mono text-xs"
              />
              <button
                type="button"
                disabled={fetchingSchema}
                onClick={() => void handleAutoFetchSchema()}
                className="apk-btn-primary inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-50"
              >
                {fetchingSchema ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {fetchingSchema ? "Fetching..." : "Auto-Fetch Schema"}
              </button>
            </div>
          </div>

          {/* Locked Developer Organization (Read-Only, Cannot Be Manually Changed) */}
          <div className="apk-inset flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                  Developer Organization (Locked)
                </div>
                <div className="apk-text-primary text-xs font-black">
                  {lockedDeveloperName}
                  <span className="apk-text-muted ml-2 font-mono text-[10px] font-normal">
                    /org/{lockedOrgSlug}
                  </span>
                </div>
              </div>
            </div>
            <span className="apk-badge-latest rounded-full px-2.5 py-0.5 text-[10px] font-bold">
              Bound to Org
            </span>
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
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                  category === c ? "apk-pill-active" : "apk-pill"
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

          {/* What's New / Fixes (Auto-Fill from Latest Release by Date/Time or AI) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="apk-text-secondary text-xs font-bold">
                What&apos;s New &amp; Fixes (Markdown)
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={fetchingWhatsNew !== null}
                  onClick={() => void handleGenerateWhatsNew("release")}
                  className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                >
                  {fetchingWhatsNew === "release" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="apk-accent-cyan h-3 w-3" />
                  )}
                  Fetch Latest Release
                </button>
                <button
                  type="button"
                  disabled={fetchingWhatsNew !== null}
                  onClick={() => void handleGenerateWhatsNew("ai")}
                  className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                >
                  {fetchingWhatsNew === "ai" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Wand2 className="apk-accent-emerald h-3 w-3" />
                  )}
                  Generate with AI
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={whatsNew}
              onChange={(e) => setWhatsNew(e.target.value)}
              placeholder="Highlights and bug fixes in the latest release (or click Fetch Latest Release / Generate with AI)..."
              className="apk-input w-full resize-y rounded-2xl px-3.5 py-2.5 font-mono text-xs leading-relaxed"
            />
            {whatsNewNotice && (
              <div className="apk-accent-emerald text-[11px] font-semibold">
                {whatsNewNotice}
              </div>
            )}
          </div>

          {/* App Metadata Grid */}
          <div className="apk-inset grid grid-cols-1 gap-3.5 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                Android Package ID
              </label>
              <input
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                placeholder="sse.world.focusflow"
                className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                Min Android Version
              </label>
              <input
                value={minAndroidVersion}
                onChange={(e) => setMinAndroidVersion(e.target.value)}
                placeholder="Android 8.0+"
                className="apk-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="apk-text-secondary mb-1 flex items-center gap-1 text-xs font-bold">
                <Calendar className="h-3 w-3" />
                Initial Release Date
              </label>
              <input
                type="date"
                value={releasedAt}
                onChange={(e) => setReleasedAt(e.target.value)}
                className="apk-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                Content Rating
              </label>
              <input
                value={contentRating}
                onChange={(e) => setContentRating(e.target.value)}
                placeholder="Everyone"
                className="apk-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                Tags (comma separated)
              </label>
              <input
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Focus, Study, Offline, Utility"
                className="apk-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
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
                          ? "scale-110 ring-2 ring-emerald-500 border-white"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 sm:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="apk-card inline-flex rounded-xl p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setLogoMode("upload")}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                      logoMode === "upload"
                        ? "bg-emerald-600 text-white"
                        : "apk-text-muted"
                    }`}
                  >
                    <Upload className="h-3 w-3" />
                    Upload PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoMode("url")}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
                      logoMode === "url"
                        ? "bg-emerald-600 text-white"
                        : "apk-text-muted"
                    }`}
                  >
                    PNG / Image URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoMode("svg")}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
                      logoMode === "svg"
                        ? "bg-emerald-600 text-white"
                        : "apk-text-muted"
                    }`}
                  >
                    Inline SVG
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    value={accent}
                    onChange={(e) => setAccent(e.target.value)}
                    placeholder="#10b981"
                    aria-label="Accent hex color"
                    className="apk-input w-24 rounded-xl px-2.5 py-1 font-mono text-[11px]"
                  />
                  {(icon || iconSvg) && (
                    <button
                      type="button"
                      onClick={() => {
                        setIcon("");
                        setIconSvg("");
                        setLogoMeta(null);
                      }}
                      className="apk-btn-danger inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                    >
                      <X className="h-3 w-3" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {logoMode === "upload" && (
                <div className="apk-card flex flex-wrap items-center justify-between gap-3 rounded-xl border-dashed p-3">
                  <div className="min-w-0">
                    <div className="apk-text-primary text-xs font-extrabold">
                      {logoMeta || "Upload a PNG logo from your device"}
                    </div>
                    <div className="apk-text-muted mt-0.5 text-[10px]">
                      Supports transparent PNG, WebP, or JPG · Auto-optimized to
                      256×256 PNG
                    </div>
                  </div>
                  <label className="apk-btn-primary inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-extrabold">
                    {processingLogo ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {processingLogo
                        ? "Optimizing..."
                        : icon.startsWith("data:image/")
                          ? "Replace PNG"
                          : "Choose PNG"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/webp,image/jpeg,.png,.webp,.jpg,.jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        void handleLogoFileChange(f);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>
              )}

              {logoMode === "url" && (
                <input
                  value={icon.startsWith("data:image/") ? "" : icon}
                  onChange={(e) => {
                    setIcon(e.target.value);
                    setIconSvg("");
                    setLogoMeta(null);
                  }}
                  placeholder="https://example.com/app-logo.png (PNG, WebP, or JPG URL)"
                  className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                />
              )}

              {logoMode === "svg" && (
                <input
                  value={iconSvg}
                  onChange={(e) => {
                    setIconSvg(e.target.value);
                    if (e.target.value.trim()) {
                      setIcon("");
                      setLogoMeta(null);
                    }
                  }}
                  placeholder="Paste raw <svg viewBox='0 0 24 24'>...</svg>"
                  className="apk-input w-full rounded-xl px-3 py-2 font-mono text-[11px]"
                />
              )}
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
              <ImageIcon className="apk-accent-emerald h-3.5 w-3.5" />
              App Photos &amp; Screenshots ({screenshots.length}/8 — upload photo or paste URL)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold">
                {uploadingShot ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="apk-accent-emerald h-3.5 w-3.5" />
                )}
                <span>{uploadingShot ? "Converting..." : "Upload Photo"}</span>
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    void handleScreenshotFileUpload(f);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
              <span className="apk-text-muted text-[10px]">
                Uploaded photos are auto-compressed to data strings and saved directly.
              </span>
            </div>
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
                className="apk-btn-secondary inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                <Plus className="apk-accent-emerald h-3.5 w-3.5" />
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
                    <span className="apk-text-primary">Screenshot #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setScreenshots((prev) => prev.filter((u) => u !== url))
                      }
                      className="apk-accent-rose cursor-pointer"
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
            <div className="apk-accent-emerald text-[10px] font-extrabold uppercase tracking-wider">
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
                      ? "apk-latest-card shadow-sm"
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
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-400/60"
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
                className="h-4 w-4 accent-emerald-600"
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

      {/* ==================== STEP 3: LIVE AUTO-FETCH, DEPRECATION & MANUAL FILES ==================== */}
      {step === 3 && (
        <section className="apk-card space-y-5 rounded-3xl p-5 sm:p-6">
          <div>
            <div className="apk-accent-emerald text-[10px] font-extrabold uppercase tracking-wider">
              Step 3 of 4
            </div>
            <h2 className="apk-text-primary mt-0.5 text-lg font-black">
              Releases, Pre-releases &amp; Deprecated APK Controls
            </h2>
            <p className="apk-text-muted mt-0.5 text-xs">
              Connect GitHub Releases for zero-bloat live sync, include
              pre-releases so users can browse previous/beta builds, and mark
              deprecated versions to block downloads automatically. Only the
              newest stable non-deprecated version is marked{" "}
              <strong>Latest</strong>.
            </p>
          </div>

          {/* Live GitHub Auto-Fetch Card */}
          <div className="apk-inset space-y-4 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="apk-text-primary flex cursor-pointer items-center gap-2.5 text-sm font-black">
                <input
                  type="checkbox"
                  checked={syncEnabled}
                  onChange={(e) => setSyncEnabled(e.target.checked)}
                  className="h-4.5 w-4.5 accent-emerald-600"
                />
                <RefreshCw className="apk-accent-cyan h-4 w-4" />
                Enable Live Auto-Fetch from GitHub Releases (Recommended)
              </label>
              <span className="apk-badge-live rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                Zero DB Bloat · ETag Cached
              </span>
            </div>

            {syncEnabled && (
              <div className="space-y-4 pt-1">
                {/* Multi-App / FocusFlow + FocusFlow Lite Tip */}
                <div className="apk-card rounded-xl p-3 text-[11px] leading-relaxed">
                  <div className="apk-accent-emerald flex items-center gap-1.5 font-extrabold">
                    <Sparkles className="h-3.5 w-3.5" />
                    Have 2 APKs in 1 Release (e.g. FocusFlow &amp; FocusFlow Lite + .apk &amp; .aab)?
                  </div>
                  <p className="apk-text-muted mt-1">
                    • To list them as <strong>separate apps</strong>: create{" "}
                    <em>FocusFlow</em> with{" "}
                    <code className="apk-accent-amber font-bold">Exclude: lite</code>{" "}
                    and <em>FocusFlow Lite</em> with{" "}
                    <code className="apk-accent-emerald font-bold">Include: lite</code>.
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
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="apk-text-secondary text-xs font-bold">
                        Releases Limit
                      </label>
                      <label className="apk-accent-emerald inline-flex cursor-pointer items-center gap-1 text-[10px] font-extrabold">
                        <input
                          type="checkbox"
                          checked={syncMaxReleases === 0}
                          onChange={(e) =>
                            setSyncMaxReleases(e.target.checked ? 0 : 25)
                          }
                          className="h-3.5 w-3.5 accent-emerald-600"
                        />
                        All
                      </label>
                    </div>
                    {syncMaxReleases === 0 ? (
                      <div className="apk-card apk-accent-emerald rounded-xl px-3 py-2 font-mono text-xs font-extrabold">
                        All Releases
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={syncMaxReleases}
                        onChange={(e) =>
                          setSyncMaxReleases(
                            Math.max(1, Math.min(500, Number(e.target.value) || 25))
                          )
                        }
                        className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                      />
                    )}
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
                      <Filter className="apk-accent-emerald h-3 w-3" />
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
                      <Filter className="apk-accent-amber h-3 w-3" />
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
                        className="apk-pill cursor-pointer rounded-lg px-2 py-0.5"
                      >
                        Only .apk
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncFormats([...DEFAULT_SYNC_FORMATS])}
                        className="apk-pill cursor-pointer rounded-lg px-2 py-0.5"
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
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                              active
                                ? fmt.value === "aab"
                                  ? "apk-badge-prerelease"
                                  : "apk-pill-active"
                                : "apk-pill opacity-75 hover:opacity-100"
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
                    className="apk-btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-45"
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
                  <div className="apk-card space-y-3 rounded-2xl p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="apk-accent-emerald font-extrabold">
                        Matched {syncPreview.builds.length} file(s) across{" "}
                        {Object.keys(syncPreview.releaseNotes).length || 1}{" "}
                        release(s)
                      </span>
                      {syncPreview.detectedEditions.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {syncPreview.detectedEditions.map((ed) => (
                            <span
                              key={ed}
                              className="apk-badge-edition rounded-md px-2 py-0.5 text-[10px] font-bold"
                            >
                              Edition: {ed}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {syncPreview.builds.length > 0 ? (
                      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                        {syncPreview.builds.map((b) => (
                          <div
                            key={b.id}
                            className="apk-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-1.5 font-mono text-[11px]"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <PlatformIcon
                                platform={b.platform}
                                className="apk-accent-emerald h-3.5 w-3.5 shrink-0"
                              />
                              <span
                                className={`apk-text-primary truncate font-bold ${
                                  b.isDeprecated ? "line-through opacity-65" : ""
                                }`}
                              >
                                {b.fileName}
                              </span>
                            </span>
                            <span className="flex shrink-0 flex-wrap items-center gap-1.5 text-[10px]">
                              {b.isLatest && (
                                <span className="apk-badge-latest rounded px-1.5 py-0.5 font-extrabold">
                                  Latest
                                </span>
                              )}
                              {b.isPrerelease && (
                                <span className="apk-badge-prerelease rounded px-1.5 py-0.5 font-bold">
                                  Pre-release
                                </span>
                              )}
                              {b.isDeprecated && (
                                <span className="apk-badge-deprecated rounded px-1.5 py-0.5 font-bold">
                                  Deprecated
                                </span>
                              )}
                              {b.edition !== "Standard" && (
                                <span className="apk-badge-edition rounded px-1.5 py-0.5 font-bold">
                                  {b.edition}
                                </span>
                              )}
                              <span className="apk-badge-previous rounded px-1.5 py-0.5 font-bold">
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
                      <div className="apk-accent-amber font-semibold">
                        No files matched your current Include/Exclude or Format
                        filters. Adjust the filters above and test again.
                      </div>
                    )}

                    {syncPreview.skippedAssets.length > 0 && (
                      <div className="apk-text-muted text-[10px]">
                        Skipped {syncPreview.skippedAssets.length} file(s):{" "}
                        {syncPreview.skippedAssets.slice(0, 8).join(", ")}
                        {syncPreview.skippedAssets.length > 6 ? "..." : ""}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Deprecated Versions (Download Blocked) Card */}
          <div className="apk-deprecated-card space-y-3 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="apk-text-primary flex items-center gap-2 text-sm font-black">
                <Ban className="apk-accent-rose h-4 w-4" />
                Deprecated Versions (Download Blocked)
              </div>
              <span className="apk-badge-deprecated rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                Blocked in UI &amp; API (HTTP 403)
              </span>
            </div>
            <p className="apk-text-secondary text-xs leading-relaxed">
              List version numbers to mark as <strong>Deprecated</strong>{" "}
              (works for both GitHub Live Sync and Manual releases). Users can
              still inspect release notes in the accordion, but downloads are
              strictly disabled. You can also 1-click Deprecate / Restore any
              version or individual APK directly on the app page.
            </p>
            <DeprecationRulePicker
              availableVersions={availableVersionsForPicker}
              selectedRules={deprecatedVersions}
              onChange={setDeprecatedVersions}
            />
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
                    className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                  >
                    <Plus className="apk-accent-emerald h-3 w-3" />
                    Add {PLATFORM_MAP[plat].shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {manualReleases.length === 0 && !syncEnabled && (
              <div className="apk-inset rounded-2xl border-dashed p-8 text-center">
                <Package className="apk-accent-emerald mx-auto h-8 w-8" />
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
                    className={`space-y-3 rounded-2xl p-4 ${
                      rel.isDeprecated ? "apk-deprecated-card" : "apk-inset"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="apk-text-primary inline-flex flex-wrap items-center gap-2 text-xs font-extrabold">
                        <PlatformIcon
                          platform={rel.platform}
                          className="apk-accent-emerald h-4 w-4"
                        />
                        Manual File #{idx + 1} ·{" "}
                        {PLATFORM_MAP[rel.platform].label} (
                        {formatExtLabel(rel.fileFormat)})
                        {rel.isPrerelease && (
                          <span className="apk-badge-prerelease rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase">
                            Pre-release
                          </span>
                        )}
                        {rel.isDeprecated && (
                          <span className="apk-badge-deprecated rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase">
                            Deprecated · Blocked
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setManualReleases((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="apk-btn-danger cursor-pointer rounded-lg p-1.5"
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

                    {/* Per-file Release Channel & Deprecation Controls */}
                    <div className="apk-card flex flex-wrap items-center gap-4 rounded-xl px-3.5 py-2.5">
                      <label className="apk-text-secondary inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
                        <input
                          type="checkbox"
                          checked={rel.isPrerelease}
                          onChange={(e) =>
                            updateManualRelease(idx, {
                              isPrerelease: e.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-amber-500"
                        />
                        <FlaskConical className="apk-accent-amber h-3.5 w-3.5" />
                        Pre-release (beta / preview)
                      </label>

                      <label className="apk-text-secondary inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
                        <input
                          type="checkbox"
                          checked={rel.isDeprecated}
                          onChange={(e) =>
                            updateManualRelease(idx, {
                              isDeprecated: e.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-rose-600"
                        />
                        <Ban className="apk-accent-rose h-3.5 w-3.5" />
                        Deprecated (block downloads)
                      </label>
                    </div>

                    {rel.isDeprecated && (
                      <input
                        value={rel.deprecationReason}
                        onChange={(e) =>
                          updateManualRelease(idx, {
                            deprecationReason: e.target.value,
                          })
                        }
                        placeholder="Optional deprecation reason (e.g. Security issue fixed in v2.0.0)"
                        className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                      />
                    )}
                  </div>
                ))}

                {/* Single Shared Version Release Notes Editor (Never duplicated per file!) */}
                <div className="apk-inset space-y-2.5 rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="apk-text-primary flex items-center gap-1.5 text-xs font-extrabold">
                      <FileText className="apk-accent-emerald h-3.5 w-3.5" />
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
                        className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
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
        <section className="apk-latest-card space-y-5 rounded-3xl p-5 sm:p-6">
          <div>
            <div className="apk-accent-emerald text-[10px] font-extrabold uppercase tracking-wider">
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
                      <span className="apk-badge-latest rounded-full px-2 py-0.5 text-[10px] font-bold">
                        {category}
                      </span>
                      {syncEnabled && normalizedSyncRepo && (
                        <span className="apk-badge-live rounded-full px-2 py-0.5 text-[9px] font-extrabold">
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
                <Layers className="apk-accent-emerald h-3.5 w-3.5" />
                Release Source &amp; Policy Summary
              </div>

              <div className="space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="apk-text-muted">Live GitHub Auto-Fetch</span>
                  <span className="apk-accent-cyan font-bold">
                    {syncEnabled && normalizedSyncRepo
                      ? normalizedSyncRepo
                      : "Disabled"}
                  </span>
                </div>
                {syncEnabled && normalizedSyncRepo && (
                  <>
                    <div className="flex justify-between gap-2">
                      <span className="apk-text-muted">Pre-releases</span>
                      <span className="apk-text-primary font-bold">
                        {syncPrereleases ? "Included" : "Stable only"} ·{" "}
                        {syncMaxReleases === 0 ? "All releases" : `up to ${syncMaxReleases} releases`}
                      </span>
                    </div>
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
                  <span className="apk-text-muted">Deprecated (Blocked)</span>
                  <span
                    className={`font-bold ${
                      parsedDeprecatedVersions.length + manualDeprecatedCount > 0
                        ? "apk-accent-rose"
                        : "apk-text-secondary"
                    }`}
                  >
                    {parsedDeprecatedVersions.length} version tag(s) ·{" "}
                    {manualDeprecatedCount} manual file(s)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="apk-text-muted">Latest Release Rule</span>
                  <span className="apk-accent-emerald font-bold">
                    Single newest stable only
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="apk-text-muted">Download Proxy</span>
                  <code className="apk-accent-emerald font-mono">
                    /api/download (Login + Deprecation Guard)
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
              className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Previous Step
            </button>
          ) : (
            <Link
              href="/studio"
              className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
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
              className="apk-btn-primary inline-flex cursor-pointer items-center gap-2 rounded-2xl px-6 py-2.5 text-xs font-extrabold"
            >
              <span>Continue to Step {step + 1}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handlePublish()}
              className="apk-btn-primary inline-flex cursor-pointer items-center gap-2 rounded-2xl px-6 py-3 text-xs font-extrabold disabled:opacity-50"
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
            <span className="apk-accent-emerald inline-flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Step {step} complete — ready to continue to Step {step + 1}.
            </span>
          ) : (
            <span className="apk-text-muted inline-flex items-center gap-1.5">
              <Lock className="apk-accent-amber h-3.5 w-3.5" />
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
