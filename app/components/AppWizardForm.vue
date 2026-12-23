<script setup lang="ts">
import type {
  ApkAppDTO,
  DeveloperOrgDTO,
  CpuArch,
  FileFormat,
  PlatformId,
  ReleaseBuildDTO,
} from "../../shared/types/apk";
import {
  ALL_ARCHS,
  ALL_FILE_FORMATS,
  DEFAULT_SYNC_FORMATS,
  compareVersionsDesc,
  PLATFORMS,
  PLATFORM_MAP,
  formatExtLabel,
} from "../../shared/utils/platforms";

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
  totalReleasesFound: number;
}

const props = defineProps<{
  mode: "create" | "edit";
  editSlug?: string;
}>();

const router = useRouter();
const toast = useToast();
const { user, loading: authLoading } = useApkAuth();

const isEdit = computed(() => props.mode === "edit" && Boolean(props.editSlug));
const step = ref<1 | 2 | 3 | 4>(1);
const loadingApp = ref(isEdit.value);
const notFound = ref(false);

// Step 1: Identity & Logo
const name = ref("");
const slug = ref("");
const category = ref("SSE App");
const accent = ref("#10b981");
const tagline = ref("");
const description = ref("");
const whatsNew = ref("");
const packageName = ref("");
const minAndroidVersion = ref("Android 8.0+");
const developerName = ref("SSE World Labs");
const developerOrg = ref<DeveloperOrgDTO | null>(null);
const loadingOrg = ref(true);
const schemaRepoInput = ref("");
const fetchingSchema = ref(false);
const schemaSources = ref<string[]>([]);

async function loadDeveloperOrg() {
  if (!user.value) {
    loadingOrg.value = false;
    return;
  }
  loadingOrg.value = true;
  try {
    const res = await $fetch<{ organization: DeveloperOrgDTO | null }>(
      "/api/studio/organization"
    );
    developerOrg.value = res.organization || null;
    if (developerOrg.value && (!isEdit.value || !user.value.isAdmin)) {
      developerName.value = developerOrg.value.name;
    }
  } catch {
    developerOrg.value = null;
  } finally {
    loadingOrg.value = false;
  }
}

watch(
  () => [authLoading.value, user.value?.sub],
  ([isLoading]) => {
    if (!isLoading) void loadDeveloperOrg();
  },
  { immediate: true }
);

async function autoFetchAppSchema() {
  const repoRaw = schemaRepoInput.value.trim() || syncRepo.value.trim() || githubUrl.value.trim();
  if (!repoRaw) {
    stepNotice.value = "Enter a GitHub repo (e.g. owner/repo or https://github.com/owner/repo) to auto-fetch schema.";
    return;
  }
  fetchingSchema.value = true;
  stepNotice.value = null;
  try {
    const res = await $fetch<{
      ok: boolean;
      repo: string;
      sourcesFound: string[];
      schema: {
        name: string;
        slug: string;
        tagline: string;
        description: string;
        packageName: string;
        minAndroidVersion: string;
        category: string;
        contentRating: string;
        accent: string;
        tags: string[];
        websiteUrl: string;
        githubUrl: string;
        icon: string | null;
        whatsNew: string;
        releasedAt: string;
        latestVersion: string;
        availablePlatforms: PlatformId[];
      };
    }>("/api/admin/fetch-app-schema", {
      method: "POST",
      body: { repo: repoRaw },
    });

    if (res?.schema) {
      const s = res.schema;
      if (s.name && (!isEdit.value || !name.value.trim())) name.value = s.name;
      if (s.slug && !isEdit.value) slug.value = s.slug;
      if (s.tagline) tagline.value = s.tagline;
      if (s.description) description.value = s.description;
      if (s.packageName) packageName.value = s.packageName;
      if (s.minAndroidVersion) minAndroidVersion.value = s.minAndroidVersion;
      if (s.category) category.value = s.category;
      if (s.contentRating) contentRating.value = s.contentRating;
      if (s.accent) accent.value = s.accent;
      if (s.tags?.length) tagsRaw.value = s.tags.join(", ");
      if (s.websiteUrl) websiteUrl.value = s.websiteUrl;
      if (s.githubUrl) githubUrl.value = s.githubUrl;
      if (s.icon) icon.value = s.icon;
      if (s.whatsNew) whatsNew.value = s.whatsNew;
      if (s.releasedAt) releasedAt.value = s.releasedAt;
      if (s.availablePlatforms?.length) {
        availablePlatforms.value = s.availablePlatforms;
      }
      if (res.repo) {
        syncEnabled.value = true;
        syncRepo.value = res.repo;
        schemaRepoInput.value = res.repo;
      }
      schemaSources.value = res.sourcesFound || [];
      toast.add({
        title: "App Schema Auto-Fetched",
        description: `Loaded metadata from ${(res.sourcesFound || ["GitHub"]).join(", ")}.`,
        color: "success",
        icon: "i-lucide-sparkles",
      });
    }
  } catch (err: any) {
    stepNotice.value =
      err?.data?.error || err?.message || "Could not auto-fetch app schema from GitHub.";
  } finally {
    fetchingSchema.value = false;
  }
}
const contentRating = ref("Everyone");
const releasedAt = ref(new Date().toISOString().slice(0, 10));
const tagsRaw = ref("");
const descTab = ref<"write" | "preview">("write");
const processingScreenshots = ref(false);
const generatingWhatsNew = ref<"release" | "ai" | null>(null);
const icon = ref("");
const iconSvg = ref("");
const logoMode = ref<"upload" | "url" | "svg">("upload");
const logoMeta = ref<string | null>(null);
const processingLogo = ref(false);
const websiteUrl = ref("");
const githubUrl = ref("");
const screenshotInput = ref("");
const screenshots = ref<string[]>([]);

// Step 2: Platforms
const availablePlatforms = ref<PlatformId[]>(["android"]);
const published = ref(true);
const featured = ref(false);
const recommended = ref(false);
const sortOrder = ref(100);

// Step 3A: Live GitHub Sync (All releases + Pre-releases enabled by default)
const syncEnabled = ref(true);
const syncRepo = ref("");
const syncIncludeRaw = ref("");
const syncExcludeRaw = ref("");
const syncFormats = ref<FileFormat[]>([...DEFAULT_SYNC_FORMATS]);
const syncPrereleases = ref(true);
const syncMaxReleases = ref(0); // 0 = All Releases
const testingSync = ref(false);
const syncPreview = ref<LivePreviewResult | null>(null);

// Step 3B: Deprecation Rules (v1.x, v1.1.x, exact)
const deprecatedVersions = ref<string[]>([]);
const existingVersions = ref<string[]>([]);
const deprecatedReleaseIds = ref<string[]>([]);
const deprecationReasons = ref<Record<string, string>>({});

// Step 3C: Manual Releases + Shared Version Notes
const manualReleases = ref<EditableRelease[]>([]);
const releaseNotes = ref<Record<string, string>>({});
const noteVersionDraft = ref("1.0.0");
const notePreview = ref(false);

const stepNotice = ref<string | null>(null);
const saving = ref(false);
const saveError = ref<string | null>(null);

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

// Load existing app in edit mode
watch(
  () => [isEdit.value, props.editSlug, authLoading.value, user.value?.sub],
  async ([edit, slugParam, isLoading, userSub]) => {
    if (!edit || !slugParam || isLoading || !userSub) return;
    loadingApp.value = true;
    try {
      const d = await $fetch<{ apps: ApkAppDTO[] }>("/api/admin/apps");
      const found = (d.apps || []).find(
        (a) => a.slug.toLowerCase() === String(slugParam).toLowerCase()
      );
      if (!found) {
        notFound.value = true;
        return;
      }
      name.value = found.name;
      slug.value = found.slug;
      category.value = found.category || "SSE App";
      accent.value = found.accent || "#10b981";
      tagline.value = found.tagline || "";
      description.value = found.description || "";
      whatsNew.value = found.whatsNew || "";
      packageName.value = found.packageName || "";
      minAndroidVersion.value = found.minAndroidVersion || "Android 8.0+";
      developerName.value = found.developerName || "SSE World Labs";
      contentRating.value = found.contentRating || "Everyone";
      releasedAt.value = (found.releasedAt || found.createdAt || new Date().toISOString()).slice(0, 10);
      tagsRaw.value = (found.tags || []).join(", ");
      icon.value = found.icon || "";
      iconSvg.value = found.iconSvg || "";
      if (found.icon?.startsWith("data:image/")) {
        logoMode.value = "upload";
        const kb = Math.round((found.icon.length * 3) / 4 / 1024);
        logoMeta.value = `Saved PNG logo (~${kb} KB)`;
      } else if (found.icon) {
        logoMode.value = "url";
      } else if (found.iconSvg) {
        logoMode.value = "svg";
      } else {
        logoMode.value = "upload";
      }

      websiteUrl.value = found.websiteUrl || "";
      githubUrl.value = found.githubUrl || "";
      screenshots.value = found.screenshots || [];
      availablePlatforms.value =
        found.availablePlatforms.length > 0
          ? found.availablePlatforms
          : ["android"];
      published.value = found.published;
      featured.value = found.featured;
      recommended.value = Boolean(found.recommended);
      sortOrder.value = found.sortOrder ?? 100;
      releaseNotes.value = found.releaseNotes || {};
      deprecatedVersions.value = found.deprecatedVersions || [];
      existingVersions.value = Array.from(
        new Set(found.releases.map((r) => r.version).filter(Boolean))
      );
      deprecatedReleaseIds.value = found.deprecatedReleaseIds || [];
      deprecationReasons.value = found.deprecationReasons || {};

      if (found.githubSync?.enabled) {
        syncEnabled.value = true;
        syncRepo.value = found.githubSync.repo || found.githubUrl || "";
        syncIncludeRaw.value = (found.githubSync.includeKeywords || []).join(", ");
        syncExcludeRaw.value = (found.githubSync.excludeKeywords || []).join(", ");
        syncFormats.value =
          found.githubSync.includeFormats?.length > 0
            ? found.githubSync.includeFormats
            : [...DEFAULT_SYNC_FORMATS];
        syncPrereleases.value = found.githubSync.includePrereleases !== false;
        syncMaxReleases.value =
          typeof found.githubSync.maxReleases === "number"
            ? found.githubSync.maxReleases
            : 0;
      } else {
        syncEnabled.value = false;
        syncRepo.value = found.githubUrl || "";
      }

      manualReleases.value = found.releases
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
      if (manualReleases.value[0]?.version) {
        noteVersionDraft.value = manualReleases.value[0].version;
      }
    } catch {
      saveError.value = "Could not load app data.";
    } finally {
      loadingApp.value = false;
    }
  },
  { immediate: true }
);

watch(githubUrl, (val) => {
  if (val.trim() && !syncRepo.value.trim()) {
    syncRepo.value = val.trim();
  }
});

// Validation
const step1Issues = computed(() => {
  const errs: string[] = [];
  if (name.value.trim().length < 2)
    errs.push("App Name (at least 2 characters) is required.");
  if (tagline.value.trim().length < 5)
    errs.push("Short Tagline (at least 5 characters) is required.");
  if (!/^#[0-9a-fA-F]{6}$/.test(accent.value.trim()))
    errs.push("Accent colour must be a 6-digit hex code (e.g. #10b981).");
  if (icon.value.trim() && !isValidIconValue(icon.value))
    errs.push("Logo must be a valid https:// URL or an uploaded PNG/WebP/JPG.");
  if (websiteUrl.value.trim() && !isValidHttpUrl(websiteUrl.value))
    errs.push("Website URL must start with https:// or http://.");
  if (githubUrl.value.trim() && !isValidHttpUrl(githubUrl.value))
    errs.push("GitHub Repo URL must start with https:// or http://.");
  return errs;
});
const step1Valid = computed(() => step1Issues.value.length === 0);

const step2Issues = computed(() =>
  availablePlatforms.value.length === 0
    ? ["Select at least 1 supported OS platform."]
    : []
);
const step2Valid = computed(
  () => step1Valid.value && step2Issues.value.length === 0
);

const normalizedSyncRepo = computed(() => normalizeRepoText(syncRepo.value));

const step3Issues = computed(() => {
  const errs: string[] = [];
  const hasValidSync =
    syncEnabled.value &&
    Boolean(normalizedSyncRepo.value) &&
    syncFormats.value.length > 0;

  if (syncEnabled.value && !normalizedSyncRepo.value) {
    errs.push("Enter a valid GitHub repository (owner/repo) or disable Auto-Fetch.");
  }
  if (syncEnabled.value && syncFormats.value.length === 0) {
    errs.push("Select at least 1 allowed file format (e.g. .apk).");
  }
  manualReleases.value.forEach((r, idx) => {
    if (!r.version.trim()) errs.push(`Manual File #${idx + 1} needs a Version.`);
    if (!r.fileName.trim()) errs.push(`Manual File #${idx + 1} needs a File Name.`);
    if (!isValidHttpUrl(r.downloadUrl)) {
      errs.push(`Manual File #${idx + 1} needs a valid https:// Download URL.`);
    }
  });
  if (!hasValidSync && manualReleases.value.length === 0) {
    errs.push("Enable Live GitHub Auto-Fetch OR add at least 1 manual release file.");
  }
  return errs;
});
const step3Valid = computed(
  () => step2Valid.value && step3Issues.value.length === 0
);

const maxUnlockedStep = computed<1 | 2 | 3 | 4>(() =>
  !step1Valid.value ? 1 : !step2Valid.value ? 2 : !step3Valid.value ? 3 : 4
);

const availableVersionsForPicker = computed(() => {
  const set = new Set<string>(existingVersions.value);
  for (const r of manualReleases.value) {
    if (r.version.trim()) set.add(r.version.trim().replace(/^v/i, ""));
  }
  if (syncPreview.value?.builds) {
    for (const b of syncPreview.value.builds) {
      if (b.version.trim()) set.add(b.version.trim().replace(/^v/i, ""));
    }
  }
  return Array.from(set);
});

function tryGoToStep(target: 1 | 2 | 3 | 4) {
  stepNotice.value = null;
  if (target <= step.value) {
    step.value = target;
    return;
  }
  if (target > maxUnlockedStep.value) {
    stepNotice.value =
      maxUnlockedStep.value === 1
        ? step1Issues.value[0]
        : maxUnlockedStep.value === 2
          ? step2Issues.value[0]
          : step3Issues.value[0];
    return;
  }
  step.value = target;
}

function handleNext() {
  stepNotice.value = null;
  if (step.value === 1) {
    if (!step1Valid.value) {
      stepNotice.value = step1Issues.value[0];
      return;
    }
    step.value = 2;
  } else if (step.value === 2) {
    if (!step2Valid.value) {
      stepNotice.value = step2Issues.value[0];
      return;
    }
    step.value = 3;
  } else if (step.value === 3) {
    if (!step3Valid.value) {
      stepNotice.value = step3Issues.value[0];
      return;
    }
    step.value = 4;
  }
}

async function handleLogoFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0] || null;
  input.value = "";
  if (!file) return;
  if (!/^image\/(png|webp|jpeg|jpg)$/i.test(file.type)) {
    stepNotice.value = "Please upload a PNG, WebP, or JPG logo image.";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    stepNotice.value = "Logo file is too large (max 5 MB).";
    return;
  }
  processingLogo.value = true;
  stepNotice.value = null;
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Read error"));
      reader.onload = () => {
        const img = new window.Image();
        img.onerror = () => reject(new Error("Image error"));
        img.onload = () => {
          const maxDim = 256;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) return reject(new Error("No canvas"));
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/png"));
        };
        img.src = String(reader.result || "");
      };
      reader.readAsDataURL(file);
    });

    if (dataUrl.length > 345_000) {
      stepNotice.value = "Optimized PNG is too large. Please use a simpler PNG.";
      return;
    }

    icon.value = dataUrl;
    iconSvg.value = "";
    const kb = Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));
    logoMeta.value = `${file.name} · PNG (${kb} KB)`;
  } catch {
    stepNotice.value = "Could not process that PNG logo file.";
  } finally {
    processingLogo.value = false;
  }
}

function addScreenshot() {
  const clean = screenshotInput.value.trim();
  if (!clean) return;
  if (!isValidHttpUrl(clean)) {
    stepNotice.value = "Screenshot URL must start with https:// or http://";
    return;
  }
  if (screenshots.value.length >= 8) {
    stepNotice.value = "Maximum 8 screenshots allowed.";
    return;
  }
  if (!screenshots.value.includes(clean)) {
    screenshots.value = [...screenshots.value, clean];
  }
  screenshotInput.value = "";
  stepNotice.value = null;
}

async function handleScreenshotFilesChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = Array.from(input.files || []);
  input.value = "";
  if (files.length === 0) return;

  const remaining = Math.max(0, 8 - screenshots.value.length);
  if (remaining === 0) {
    stepNotice.value = "Maximum 8 app photos allowed. Remove one first.";
    return;
  }

  processingScreenshots.value = true;
  stepNotice.value = null;
  try {
    const added: string[] = [];
    for (const file of files.slice(0, remaining)) {
      if (!/^image\/(png|webp|jpeg|jpg)$/i.test(file.type)) continue;
      if (file.size > 10 * 1024 * 1024) continue;

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Read error"));
        reader.onload = () => {
          const img = new window.Image();
          img.onerror = () => reject(new Error("Image decode error"));
          img.onload = () => {
            const maxDim = 1080;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            if (!ctx) return reject(new Error("No canvas"));
            ctx.drawImage(img, 0, 0, w, h);
            let out = canvas.toDataURL("image/webp", 0.82);
            if (!out.startsWith("data:image/webp")) {
              out = canvas.toDataURL("image/jpeg", 0.82);
            }
            resolve(out);
          };
          img.src = String(reader.result || "");
        };
        reader.readAsDataURL(file);
      });

      if (dataUrl.length <= 920_000 && !screenshots.value.includes(dataUrl)) {
        added.push(dataUrl);
      }
    }
    if (added.length > 0) {
      screenshots.value = [...screenshots.value, ...added].slice(0, 8);
    }
  } catch {
    stepNotice.value = "Could not process one or more screenshot photos.";
  } finally {
    processingScreenshots.value = false;
  }
}

async function generateWhatsNewHandler(mode: "release" | "ai") {
  generatingWhatsNew.value = mode;
  stepNotice.value = null;
  try {
    const repoSlug = normalizedSyncRepo.value || normalizeRepoText(githubUrl.value);
    let latestVersion = "";
    let latestChangelog = "";

    // Only use local fallback when no GitHub repo is configured; otherwise let the server fetch the most recent release by date & time
    if (!repoSlug) {
      const sortedManual = [...manualReleases.value]
        .filter((r) => !r.isDeprecated)
        .sort((a, b) => compareVersionsDesc(a.version, b.version));
      if (sortedManual[0]) {
        latestVersion = sortedManual[0].version;
        latestChangelog =
          releaseNotes.value[sortedManual[0].version] || sortedManual[0].changelog || "";
      }
      if (!latestChangelog) {
        const sortedKeys = Object.keys(releaseNotes.value).sort((a, b) =>
          compareVersionsDesc(a, b)
        );
        if (sortedKeys.length > 0) {
          latestVersion = sortedKeys[0];
          latestChangelog = releaseNotes.value[sortedKeys[0]] || "";
        }
      }
    }

    const res = await $fetch<{
      ok: boolean;
      whatsNew: string;
      source: string;
      version?: string | null;
      releasedAt?: string | null;
    }>("/api/admin/generate-whats-new", {
      method: "POST",
      body: {
        mode,
        forceLatest: Boolean(repoSlug),
        appName: name.value.trim() || "SSE App",
        version: latestVersion,
        changelog: latestChangelog,
        description: description.value.trim() || tagline.value.trim(),
        repo: repoSlug,
      },
    });
    if (res?.whatsNew) {
      whatsNew.value = res.whatsNew;
      const dateStr = res.releasedAt
        ? new Date(res.releasedAt).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })
        : "";
      toast.add({
        title: res.source === "ai" ? "Generated with AI" : "Filled from Latest Release",
        description: res.version
          ? `Based on v${res.version}${dateStr ? ` (${dateStr})` : ""}`
          : "Ready to review and publish.",
        color: "success",
        icon: "i-lucide-sparkles",
      });
    }
  } catch (err: unknown) {
    stepNotice.value =
      err instanceof Error ? err.message : "Could not generate What's New notes.";
  } finally {
    generatingWhatsNew.value = null;
  }
}

function togglePlatform(plat: PlatformId) {
  if (availablePlatforms.value.includes(plat)) {
    availablePlatforms.value = availablePlatforms.value.filter((p) => p !== plat);
  } else {
    availablePlatforms.value = [...availablePlatforms.value, plat];
  }
}

function toggleSyncFormat(fmt: FileFormat) {
  if (syncFormats.value.includes(fmt)) {
    syncFormats.value = syncFormats.value.filter((f) => f !== fmt);
  } else {
    syncFormats.value = [...syncFormats.value, fmt];
  }
}

async function testLiveGitHubSync() {
  if (!normalizedSyncRepo.value) {
    stepNotice.value = "Enter a GitHub repo as owner/repo first.";
    return;
  }
  testingSync.value = true;
  stepNotice.value = null;
  try {
    const qs = new URLSearchParams({
      repo: normalizedSyncRepo.value,
      formats: syncFormats.value.join(","),
      maxReleases: String(syncMaxReleases.value),
      refresh: "1",
    });
    if (syncIncludeRaw.value.trim()) qs.set("include", syncIncludeRaw.value.trim());
    if (syncExcludeRaw.value.trim()) qs.set("exclude", syncExcludeRaw.value.trim());
    if (syncPrereleases.value) qs.set("prereleases", "1");

    const j = await $fetch<LivePreviewResult>(
      `/api/admin/github-release?${qs.toString()}`
    );
    syncPreview.value = j;
    const foundPlats = (j.builds || []).map((b) => b.platform);
    if (foundPlats.length > 0) {
      availablePlatforms.value = Array.from(
        new Set([...availablePlatforms.value, ...foundPlats])
      );
    }
  } catch (err: unknown) {
    stepNotice.value =
      err instanceof Error ? err.message : "Could not preview GitHub releases.";
  } finally {
    testingSync.value = false;
  }
}

async function handlePublish() {
  if (!step3Valid.value) {
    saveError.value = "Complete all required steps before publishing.";
    return;
  }
  saving.value = true;
  saveError.value = null;
  try {
    const githubSyncPayload =
      syncEnabled.value && normalizedSyncRepo.value
        ? {
            enabled: true,
            repo: normalizedSyncRepo.value,
            includeKeywords: parseKeywords(syncIncludeRaw.value),
            excludeKeywords: parseKeywords(syncExcludeRaw.value),
            includeFormats: syncFormats.value,
            includePrereleases: syncPrereleases.value,
            maxReleases: syncMaxReleases.value,
          }
        : null;

    const res = await $fetch<{ ok: boolean; slug: string }>("/api/admin/apps", {
      method: isEdit.value ? "PATCH" : "POST",
      body: {
        slug: isEdit.value ? props.editSlug : slug.value.trim() || undefined,
        name: name.value.trim(),
        tagline: tagline.value.trim(),
        description: description.value.trim(),
        whatsNew: whatsNew.value.trim(),
        packageName: packageName.value.trim(),
        minAndroidVersion: minAndroidVersion.value.trim(),
        developerName: developerName.value.trim() || "SSE World Labs",
        contentRating: contentRating.value.trim() || "Everyone",
        releasedAt: releasedAt.value.trim(),
        tags: parseKeywords(tagsRaw.value),
        category: category.value.trim() || "SSE App",
        accent: accent.value.trim(),
        icon: icon.value.trim(),
        iconSvg: iconSvg.value.trim(),
        websiteUrl: websiteUrl.value.trim(),
        githubUrl:
          githubUrl.value.trim() ||
          (normalizedSyncRepo.value
            ? `https://github.com/${normalizedSyncRepo.value}`
            : ""),
        screenshots: screenshots.value,
        githubSync: githubSyncPayload,
        releaseNotes: releaseNotes.value,
        deprecatedVersions: deprecatedVersions.value,
        deprecatedReleaseIds: deprecatedReleaseIds.value,
        deprecationReasons: deprecationReasons.value,
        availablePlatforms: availablePlatforms.value,
        releases: manualReleases.value.map((r) => ({
          ...r,
          sha256: r.sha256.trim() || null,
          minOsVersion: r.minOsVersion.trim() || null,
          deprecationReason: r.isDeprecated
            ? r.deprecationReason.trim() || null
            : null,
          changelog: "",
          source: "manual",
        })),
        published: published.value,
        featured: featured.value,
        recommended: recommended.value,
        sortOrder: Number(sortOrder.value) || 100,
      },
    });

    toast.add({
      title: isEdit.value ? "Changes Saved" : "App Published",
      description: `${name.value} is live on SSE Store.`,
      color: "success",
      icon: "i-lucide-rocket",
    });
    await router.push(
      `/app/${encodeURIComponent(res.slug || slug.value || props.editSlug || "")}`
    );
  } catch (err: unknown) {
    saveError.value =
      err instanceof Error ? err.message : "Could not save app.";
  } finally {
    saving.value = false;
  }
}

const platformSelectItems = PLATFORMS.map((p) => ({
  label: p.label,
  value: p.id,
}));
const formatSelectItems = ALL_FILE_FORMATS.map((f) => ({
  label: f.label,
  value: f.value,
}));
const archSelectItems = ALL_ARCHS.map((a) => ({
  label: a.label,
  value: a.value,
}));

const stepsMeta = computed(() => [
  {
    num: 1 as const,
    title: "App Identity",
    subtitle: "Name, PNG Logo & Bio",
    done: step1Valid.value && step.value > 1,
    locked: false,
  },
  {
    num: 2 as const,
    title: "OS Platforms",
    subtitle: "Android, Win, Mac...",
    done: step2Valid.value && step.value > 2,
    locked: !step1Valid.value,
  },
  {
    num: 3 as const,
    title: "Releases & Rules",
    subtitle: "All Releases, v1.x Block",
    done: step3Valid.value && step.value > 3,
    locked: !step2Valid.value,
  },
  {
    num: 4 as const,
    title: "Review & Publish",
    subtitle: "Live Preview",
    done: false,
    locked: !step3Valid.value,
  },
]);

const manualDeprecatedCount = computed(
  () => manualReleases.value.filter((r) => r.isDeprecated).length
);

function updateReleaseNoteForDraft(val: string) {
  const k = noteVersionDraft.value.trim().replace(/^v/i, "");
  if (!k) return;
  releaseNotes.value = {
    ...releaseNotes.value,
    [k]: val,
  };
}
</script>

<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <div v-if="authLoading || loadingApp || loadingOrg" class="space-y-4">
      <USkeleton class="h-14 rounded-2xl" />
      <USkeleton class="h-96 rounded-2xl" />
    </div>

    <UCard v-else-if="!user" class="mx-auto mt-10 max-w-md py-8 text-center">
      <div class="flex flex-col items-center gap-3">
        <UIcon name="i-lucide-user-check" class="size-9 text-primary" />
        <h1 class="text-lg font-black text-highlighted">Sign In Required</h1>
        <p class="text-xs text-muted">
          Sign in with your SSE Account to submit or edit apps in Publisher Studio.
        </p>
        <UButton
          to="/api/auth/login?next=/studio"
          external
          color="primary"
          label="Sign In with SSE Account"
        />
      </div>
    </UCard>

    <UCard v-else-if="!user.isAdmin && !developerOrg" class="mx-auto mt-10 max-w-md py-8 text-center">
      <div class="flex flex-col items-center gap-3">
        <UIcon name="i-lucide-building-2" class="size-9 text-primary" />
        <h1 class="text-lg font-black text-highlighted">Set Up Developer Organization</h1>
        <p class="text-xs text-muted">
          Before publishing apps to SSE Store, set up your Developer Organization name and profile in Studio.
        </p>
        <UButton to="/studio" color="primary" icon="i-lucide-arrow-right" label="Set Up Organization" />
      </div>
    </UCard>

    <UCard v-else-if="notFound" class="mx-auto mt-10 max-w-md py-8 text-center">
      <div class="flex flex-col items-center gap-3">
        <UIcon name="i-lucide-alert-triangle" class="size-9 text-warning" />
        <h1 class="text-lg font-black text-highlighted">App Not Found</h1>
        <UButton to="/studio" color="primary" icon="i-lucide-arrow-left" label="Back to Studio" />
      </div>
    </UCard>

    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <UButton
            to="/studio"
            color="primary"
            variant="link"
            size="xs"
            icon="i-lucide-arrow-left"
            label="Back to Publisher Studio"
            class="px-0"
          />
          <h1 class="text-2xl font-black tracking-tight text-highlighted sm:text-3xl">
            {{ isEdit ? `Edit App · ${name || editSlug}` : "Add New App" }}
          </h1>
        </div>
        <UBadge color="neutral" variant="soft" size="md" :label="`Step ${step} of 4`" />
      </div>

      <!-- Step Progress -->
      <UCard :ui="{ body: 'p-3 sm:p-4' }">
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            v-for="s in stepsMeta"
            :key="s.num"
            type="button"
            :disabled="s.locked"
            :class="[
              'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition',
              step === s.num
                ? 'border-primary bg-primary/10'
                : s.done
                  ? 'cursor-pointer border-primary/40 bg-primary/5 hover:border-primary'
                  : s.locked
                    ? 'cursor-not-allowed border-default bg-muted/40 opacity-50'
                    : 'cursor-pointer border-default bg-muted/30 hover:border-primary/50',
            ]"
            @click="tryGoToStep(s.num)"
          >
            <span
              :class="[
                'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-black',
                s.done || step === s.num
                  ? 'bg-primary text-white'
                  : 'bg-accented text-muted',
              ]"
            >
              <UIcon v-if="s.done" name="i-lucide-check" class="size-3.5" />
              <UIcon v-else-if="s.locked" name="i-lucide-lock" class="size-3" />
              <span v-else>{{ s.num }}</span>
            </span>
            <div class="min-w-0">
              <div class="truncate text-xs font-extrabold text-highlighted">
                {{ s.title }}
              </div>
              <div class="truncate text-[10px] text-muted">{{ s.subtitle }}</div>
            </div>
          </button>
        </div>
      </UCard>

      <UAlert
        v-if="stepNotice || saveError"
        color="error"
        variant="soft"
        icon="i-lucide-alert-triangle"
        :title="saveError || stepNotice || ''"
      />

      <!-- ==================== STEP 1 ==================== -->
      <UCard v-if="step === 1" :ui="{ body: 'space-y-5 p-5 sm:p-6' }">
        <div>
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-primary">
            Step 1 of 4
          </div>
          <h2 class="mt-0.5 text-lg font-black text-highlighted">
            App Identity, PNG Logo &amp; Description
          </h2>
        </div>

        <!-- Auto-Fetch App Schema from GitHub -->
        <div class="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <UIcon name="i-lucide-sparkles" class="size-4 text-primary" />
              <span class="text-xs font-extrabold text-highlighted">
                Auto-Fetch App Schema from GitHub
              </span>
            </div>
            <div v-if="schemaSources.length > 0" class="flex flex-wrap gap-1">
              <UBadge
                v-for="src in schemaSources"
                :key="src"
                color="primary"
                variant="subtle"
                size="xs"
              >
                {{ src }}
              </UBadge>
            </div>
          </div>
          <p class="text-[11px] text-muted">
            Paste a GitHub repo to automatically read <code class="font-mono">sse-store.json</code>, <code class="font-mono">app.json</code>, <code class="font-mono">package.json</code>, repo info, and the latest release.
          </p>
          <div class="flex flex-col gap-2 sm:flex-row">
            <UInput
              v-model="schemaRepoInput"
              icon="i-lucide-github"
              placeholder="owner/repo or https://github.com/owner/repo"
              class="flex-1"
            />
            <UButton
              color="primary"
              icon="i-lucide-wand-sparkles"
              :loading="fetchingSchema"
              label="Auto-Fetch Schema"
              @click="autoFetchAppSchema"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div class="sm:col-span-5">
            <label class="mb-1.5 block text-xs font-bold text-default">App Name *</label>
            <UInput v-model="name" placeholder="e.g. FocusFlow" />
          </div>
          <div class="sm:col-span-4">
            <label class="mb-1.5 block text-xs font-bold text-default">
              URL Slug {{ isEdit ? "(locked)" : "(auto if blank)" }}
            </label>
            <UInput
              v-model="slug"
              :disabled="isEdit"
              placeholder="focusflow"
              class="font-mono"
            />
          </div>
          <div class="sm:col-span-3">
            <label class="mb-1.5 block text-xs font-bold text-default">Category</label>
            <UInput v-model="category" placeholder="Productivity" />
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[10px] font-bold uppercase text-muted">Quick:</span>
          <UButton
            v-for="c in QUICK_CATEGORIES"
            :key="c"
            size="xs"
            :color="category === c ? 'primary' : 'neutral'"
            :variant="category === c ? 'soft' : 'outline'"
            :label="c"
            @click="category = c"
          />
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-bold text-default">Short Tagline *</label>
          <UInput
            v-model="tagline"
            maxlength="160"
            placeholder="Distraction-free focus timer & study task tracker."
          />
        </div>

        <!-- Markdown Description -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <label class="text-xs font-bold text-default">
              Full Description (Markdown + Shiki Code Blocks)
            </label>
            <div class="flex gap-1">
              <UButton
                size="xs"
                :color="descTab === 'write' ? 'primary' : 'neutral'"
                :variant="descTab === 'write' ? 'solid' : 'outline'"
                label="Write"
                @click="descTab = 'write'"
              />
              <UButton
                size="xs"
                :color="descTab === 'preview' ? 'primary' : 'neutral'"
                :variant="descTab === 'preview' ? 'solid' : 'outline'"
                icon="i-lucide-eye"
                label="Preview"
                @click="descTab = 'preview'"
              />
            </div>
          </div>
          <UTextarea
            v-if="descTab === 'write'"
            v-model="description"
            :rows="4"
            placeholder="Write features, requirements, or install steps in Markdown..."
            class="font-mono"
          />
          <div
            v-else
            class="min-h-28 rounded-xl border border-default bg-muted/30 p-4"
          >
            <MarkdownViewer
              :content="description"
              empty-text="Nothing written yet."
            />
          </div>
        </div>

        <!-- Logo Picker (PNG Upload | Image URL | Inline SVG) -->
        <div class="grid grid-cols-1 gap-4 rounded-2xl border border-default bg-muted/30 p-4 sm:grid-cols-12">
          <div class="flex items-center gap-3 sm:col-span-4">
            <AppIconBadge
              :name="name || 'SSE App'"
              :accent="accent"
              :icon="icon.trim() || null"
              :icon-svg="iconSvg.trim() || null"
              size="lg"
            />
            <div class="min-w-0">
              <div class="text-xs font-extrabold text-highlighted">Logo Preview</div>
              <div class="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  v-for="hex in ACCENT_SWATCHES"
                  :key="hex"
                  type="button"
                  :style="{ backgroundColor: hex }"
                  :class="[
                    'size-5 cursor-pointer rounded-full border-2 transition',
                    accent.toLowerCase() === hex
                      ? 'scale-110 border-white ring-2 ring-primary'
                      : 'border-transparent',
                  ]"
                  @click="accent = hex"
                />
              </div>
            </div>
          </div>

          <div class="space-y-3 sm:col-span-8">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap gap-1">
                <UButton
                  size="xs"
                  icon="i-lucide-upload"
                  label="Upload PNG"
                  :color="logoMode === 'upload' ? 'primary' : 'neutral'"
                  :variant="logoMode === 'upload' ? 'solid' : 'outline'"
                  @click="logoMode = 'upload'"
                />
                <UButton
                  size="xs"
                  label="PNG / Image URL"
                  :color="logoMode === 'url' ? 'primary' : 'neutral'"
                  :variant="logoMode === 'url' ? 'solid' : 'outline'"
                  @click="logoMode = 'url'"
                />
                <UButton
                  size="xs"
                  label="Inline SVG"
                  :color="logoMode === 'svg' ? 'primary' : 'neutral'"
                  :variant="logoMode === 'svg' ? 'solid' : 'outline'"
                  @click="logoMode = 'svg'"
                />
              </div>

              <div class="flex items-center gap-2">
                <UInput v-model="accent" size="xs" class="w-24 font-mono" />
                <UButton
                  v-if="icon || iconSvg"
                  size="xs"
                  color="error"
                  variant="soft"
                  icon="i-lucide-x"
                  label="Clear"
                  @click="
                    icon = '';
                    iconSvg = '';
                    logoMeta = null;
                  "
                />
              </div>
            </div>

            <div
              v-if="logoMode === 'upload'"
              class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-default bg-elevated p-3"
            >
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-highlighted">
                  {{ logoMeta || "Upload a PNG logo from your device" }}
                </div>
                <div class="text-[11px] text-muted">
                  Transparent PNG, WebP, or JPG · Auto-optimized to 256×256 PNG
                </div>
              </div>
              <label class="cursor-pointer">
                <UButton
                  as="span"
                  size="xs"
                  color="primary"
                  icon="i-lucide-upload"
                  :loading="processingLogo"
                  :label="
                    icon.startsWith('data:image/') ? 'Replace PNG' : 'Choose PNG'
                  "
                />
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg,.png,.webp,.jpg,.jpeg"
                  class="hidden"
                  @change="handleLogoFileChange"
                />
              </label>
            </div>

            <UInput
              v-else-if="logoMode === 'url'"
              :model-value="icon.startsWith('data:image/') ? '' : icon"
              placeholder="https://example.com/logo.png"
              class="font-mono"
              @update:model-value="
                (v) => {
                  icon = String(v || '');
                  iconSvg = '';
                  logoMeta = null;
                }
              "
            />

            <UInput
              v-else
              v-model="iconSvg"
              placeholder="Paste raw <svg viewBox='0 0 24 24'>...</svg>"
              class="font-mono"
              @update:model-value="
                (v) => {
                  if (String(v || '').trim()) {
                    icon = '';
                    logoMeta = null;
                  }
                }
              "
            />
          </div>
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="mb-1.5 block text-xs font-bold text-default">
              Official Website URL (optional)
            </label>
            <UInput v-model="websiteUrl" placeholder="https://..." class="font-mono" />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-bold text-default">
              GitHub Repo URL (pre-fills Step 3)
            </label>
            <UInput
              v-model="githubUrl"
              placeholder="https://github.com/sse-web/focusflow"
              class="font-mono"
            />
          </div>
        </div>

        <!-- What's New & Fixes -->
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="block text-xs font-bold text-default">
              What's New &amp; Fixes (auto-syncs from latest release if left blank)
            </label>
            <div class="flex flex-wrap items-center gap-1.5">
              <UButton
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-git-commit-horizontal"
                :loading="generatingWhatsNew === 'release'"
                :disabled="Boolean(generatingWhatsNew)"
                label="From Release"
                @click="generateWhatsNewHandler('release')"
              />
              <UButton
                size="xs"
                color="primary"
                variant="soft"
                icon="i-lucide-sparkles"
                :loading="generatingWhatsNew === 'ai'"
                :disabled="Boolean(generatingWhatsNew)"
                label="Generate with AI"
                @click="generateWhatsNewHandler('ai')"
              />
            </div>
          </div>
          <UTextarea
            v-model="whatsNew"
            :rows="4"
            placeholder="Leave blank to auto-fill from your latest GitHub release, or click 'Generate with AI'..."
            class="font-mono"
          />
        </div>

        <!-- Play Store Details & Compatibility -->
        <div class="grid grid-cols-1 gap-4 rounded-2xl border border-default bg-muted/20 p-4 sm:grid-cols-3">
          <div>
            <label class="mb-1.5 block text-xs font-bold text-default">
              Android Package ID
            </label>
            <UInput
              v-model="packageName"
              placeholder="sse.world.spectrum"
              class="font-mono"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-bold text-default">
              Min Android Version
            </label>
            <UInput
              v-model="minAndroidVersion"
              placeholder="Android 8.0+"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-bold text-default">
              Initial Release Date
            </label>
            <UInput
              v-model="releasedAt"
              type="date"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-bold text-default">
              Developer / Organization Name
            </label>
            <UInput
              v-model="developerName"
              :disabled="!user?.isAdmin && Boolean(developerOrg)"
              placeholder="SSE World Labs"
            />
            <p v-if="!user?.isAdmin && developerOrg" class="mt-1 text-[10px] text-muted">
              Linked to your Developer Organization (/org/{{ developerOrg.slug }})
            </p>
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-bold text-default">
              Content Rating
            </label>
            <UInput
              v-model="contentRating"
              placeholder="Everyone"
            />
          </div>
          <div>
            <label class="mb-1.5 block text-xs font-bold text-default">
              Tags (comma separated)
            </label>
            <UInput
              v-model="tagsRaw"
              placeholder="AI, Offline, Utility"
            />
          </div>
        </div>

        <!-- Visibility & Recommended Badges (SSE Admins Only) -->
        <div v-if="user?.isAdmin" class="flex flex-wrap items-center gap-4 rounded-xl border border-default bg-muted/20 px-4 py-3">
          <label class="flex items-center gap-2 text-xs font-bold text-default cursor-pointer">
            <input v-model="recommended" type="checkbox" class="rounded accent-emerald-500" />
            <span>Recommended (Editor's Choice)</span>
          </label>
          <label class="flex items-center gap-2 text-xs font-bold text-default cursor-pointer">
            <input v-model="featured" type="checkbox" class="rounded accent-emerald-500" />
            <span>Featured Banner</span>
          </label>
        </div>

        <!-- App Photos / Screenshots (Upload as Data String OR URL) -->
        <div class="space-y-3 rounded-2xl border border-default bg-muted/20 p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label class="block text-xs font-bold text-default">
                App Photos &amp; Screenshots ({{ screenshots.length }}/8)
              </label>
              <p class="text-[11px] text-muted">
                Upload photos directly (auto-converted to optimized data strings) or paste an image URL.
              </p>
            </div>
            <label class="cursor-pointer">
              <UButton
                as="span"
                size="xs"
                color="primary"
                variant="soft"
                icon="i-lucide-image-plus"
                :loading="processingScreenshots"
                label="Upload Photos"
              />
              <input
                type="file"
                multiple
                accept="image/png,image/webp,image/jpeg,.png,.webp,.jpg,.jpeg"
                class="hidden"
                @change="handleScreenshotFilesChange"
              />
            </label>
          </div>

          <div class="flex gap-2">
            <UInput
              v-model="screenshotInput"
              placeholder="Or paste https://.../screenshot.png"
              class="flex-1 font-mono"
              @keydown.enter.prevent="addScreenshot"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              label="Add URL"
              @click="addScreenshot"
            />
          </div>

          <div v-if="screenshots.length > 0" class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div
              v-for="(imgSrc, idx) in screenshots"
              :key="idx"
              class="group relative rounded-xl overflow-hidden border border-default bg-zinc-950/60 aspect-[9/16] max-h-44"
            >
              <img
                :src="imgSrc"
                :alt="`Screenshot ${idx + 1}`"
                class="h-full w-full object-cover"
              />
              <span class="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-mono text-white">
                {{ imgSrc.startsWith("data:image/") ? `~${Math.max(1, Math.round((imgSrc.length * 3) / 4 / 1024))} KB` : "URL" }}
              </span>
              <button
                type="button"
                class="absolute top-1.5 right-1.5 flex size-6 cursor-pointer items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600"
                @click="screenshots = screenshots.filter((_, i) => i !== idx)"
              >
                <UIcon name="i-lucide-x" class="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      </UCard>

      <!-- ==================== STEP 2 ==================== -->
      <UCard v-if="step === 2" :ui="{ body: 'space-y-5 p-5 sm:p-6' }">
        <div>
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-primary">
            Step 2 of 4
          </div>
          <h2 class="mt-0.5 text-lg font-black text-highlighted">
            Select Supported Operating Systems
          </h2>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            v-for="p in PLATFORMS"
            :key="p.id"
            type="button"
            :class="[
              'flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-4 text-left transition',
              availablePlatforms.includes(p.id)
                ? 'border-primary bg-primary/10'
                : 'border-default bg-muted/30 hover:border-primary/50',
            ]"
            @click="togglePlatform(p.id)"
          >
            <div class="flex items-start gap-3">
              <span
                class="inline-flex size-10 shrink-0 items-center justify-center rounded-xl"
                :style="{ backgroundColor: `${p.accent}20`, color: p.accent }"
              >
                <PlatformIcon :platform="p.id" class="size-5" />
              </span>
              <div>
                <div class="text-sm font-extrabold text-highlighted">
                  {{ p.label }}
                </div>
                <div class="mt-0.5 font-mono text-[10px] text-muted">
                  {{ p.formats.map(formatExtLabel).join(" · ") }}
                </div>
              </div>
            </div>
            <UIcon
              v-if="availablePlatforms.includes(p.id)"
              name="i-lucide-check-circle-2"
              class="size-5 text-primary"
            />
          </button>
        </div>

        <div class="grid grid-cols-1 gap-4 rounded-2xl border border-default bg-muted/30 p-4 sm:grid-cols-3">
          <UCheckbox v-model="published" label="Published on Storefront" />
          <UCheckbox v-model="featured" color="warning" label="Featured App Badge" />
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold text-muted">Sort Order:</span>
            <UInput
              v-model.number="sortOrder"
              type="number"
              min="1"
              max="999"
              size="xs"
              class="w-24 font-mono"
            />
          </div>
        </div>
      </UCard>

      <!-- ==================== STEP 3 ==================== -->
      <UCard v-if="step === 3" :ui="{ body: 'space-y-5 p-5 sm:p-6' }">
        <div>
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-primary">
            Step 3 of 4
          </div>
          <h2 class="mt-0.5 text-lg font-black text-highlighted">
            Releases, Pre-releases &amp; Wildcard Deprecation Rules
          </h2>
          <p class="mt-0.5 text-xs text-muted">
            Fetch all GitHub releases automatically, include pre-releases, and
            block deprecated versions like <code>v1.x</code> or <code>v1.1.x</code>.
            Only the newest stable non-deprecated version is marked <strong>Latest</strong>.
          </p>
        </div>

        <!-- Live GitHub Auto-Fetch -->
        <div class="space-y-4 rounded-2xl border border-default bg-muted/30 p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UCheckbox
              v-model="syncEnabled"
              label="Enable Live Auto-Fetch from GitHub Releases (Recommended)"
              :ui="{ label: 'font-extrabold text-sm' }"
            />
            <UBadge color="info" variant="subtle" label="Zero DB Bloat · ETag Cached" />
          </div>

          <div v-if="syncEnabled" class="space-y-4 pt-1">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div class="sm:col-span-6">
                <label class="mb-1 block text-xs font-bold text-default">
                  GitHub Repository (owner/repo) *
                </label>
                <UInput
                  v-model="syncRepo"
                  placeholder="sse-web/focusflow"
                  class="font-mono"
                />
              </div>

              <div class="sm:col-span-3">
                <div class="mb-1 flex items-center justify-between">
                  <label class="text-xs font-bold text-default">Releases</label>
                  <UCheckbox
                    :model-value="syncMaxReleases === 0"
                    label="All"
                    size="xs"
                    @update:model-value="(v) => (syncMaxReleases = v ? 0 : 25)"
                  />
                </div>
                <div
                  v-if="syncMaxReleases === 0"
                  class="rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 font-mono text-xs font-extrabold text-primary"
                >
                  All Releases
                </div>
                <UInput
                  v-else
                  v-model.number="syncMaxReleases"
                  type="number"
                  min="1"
                  max="500"
                  class="font-mono"
                />
              </div>

              <div class="flex items-end pb-1.5 sm:col-span-3">
                <UCheckbox
                  v-model="syncPrereleases"
                  color="warning"
                  label="Include Pre-releases"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label class="mb-1 block text-xs font-bold text-default">
                  Include Filenames Containing (optional)
                </label>
                <UInput
                  v-model="syncIncludeRaw"
                  placeholder="e.g. lite (comma separated)"
                  class="font-mono"
                />
              </div>
              <div>
                <label class="mb-1 block text-xs font-bold text-default">
                  Exclude Filenames Containing (optional)
                </label>
                <UInput
                  v-model="syncExcludeRaw"
                  placeholder="e.g. lite, debug"
                  class="font-mono"
                />
              </div>
            </div>

            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="text-xs font-bold text-default">Allowed Formats</label>
                <div class="flex gap-1.5">
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="outline"
                    label="Only .apk"
                    @click="syncFormats = ['apk']"
                  />
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="outline"
                    label="Direct Installable (No .aab)"
                    @click="syncFormats = [...DEFAULT_SYNC_FORMATS]"
                  />
                </div>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <UButton
                  v-for="fmt in ALL_FILE_FORMATS.filter((f) => f.value !== 'other')"
                  :key="fmt.value"
                  size="xs"
                  :color="
                    syncFormats.includes(fmt.value)
                      ? fmt.value === 'aab'
                        ? 'warning'
                        : 'primary'
                      : 'neutral'
                  "
                  :variant="syncFormats.includes(fmt.value) ? 'soft' : 'outline'"
                  :label="formatExtLabel(fmt.value)"
                  class="font-mono"
                  @click="toggleSyncFormat(fmt.value)"
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-mono text-xs text-muted">
                {{
                  normalizedSyncRepo
                    ? `Live sync: github.com/${normalizedSyncRepo}`
                    : "Enter owner/repo above to preview"
                }}
              </span>
              <UButton
                color="info"
                variant="soft"
                icon="i-lucide-refresh-cw"
                :loading="testingSync"
                :disabled="!normalizedSyncRepo"
                label="Test & Preview Live Match"
                @click="testLiveGitHubSync"
              />
            </div>

            <div
              v-if="syncPreview"
              class="space-y-2 rounded-xl border border-primary/30 bg-elevated p-3.5 text-xs"
            >
              <div class="font-extrabold text-primary">
                Matched {{ syncPreview.builds.length }} file(s) across
                {{ syncPreview.totalReleasesFound }} GitHub release(s)
              </div>
              <div class="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                <div
                  v-for="b in syncPreview.builds"
                  :key="b.id"
                  class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-muted bg-muted/30 px-2.5 py-1.5 font-mono text-[11px]"
                >
                  <span class="truncate font-bold text-highlighted">
                    {{ b.fileName }}
                  </span>
                  <div class="flex items-center gap-1">
                    <UBadge v-if="b.isLatest" color="primary" size="xs" label="Latest" />
                    <UBadge
                      v-if="b.isPrerelease"
                      color="warning"
                      variant="subtle"
                      size="xs"
                      label="Pre"
                    />
                    <span class="text-muted">v{{ b.version }} · {{ b.fileSize }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Deprecated Versions (Wildcard Combobox + Checkboxes) -->
        <div class="space-y-3 rounded-2xl border border-error/35 bg-error/5 p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-sm font-black text-highlighted">
              <UIcon name="i-lucide-ban" class="size-4 text-error" />
              <span>Deprecated Versions (v1.x / v1.1.x · Download Blocked)</span>
            </div>
            <UBadge color="error" variant="subtle" label="HTTP 403 Protected" />
          </div>
          <DeprecationRulePicker
            :available-versions="availableVersionsForPicker"
            v-model="deprecatedVersions"
          />
        </div>

        <!-- Manual Direct Files -->
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-highlighted">
                Manual Direct Files (Optional · {{ manualReleases.length }})
              </div>
              <p class="text-[11px] text-muted">
                Host direct files outside GitHub Releases (R2, CDN, etc.).
              </p>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <UButton
                v-for="plat in availablePlatforms.slice(0, 4)"
                :key="plat"
                size="xs"
                color="neutral"
                variant="outline"
                icon="i-lucide-plus"
                :label="`Add ${PLATFORM_MAP[plat].shortLabel}`"
                @click="manualReleases = [...manualReleases, createEmptyRelease(plat)]"
              />
            </div>
          </div>

          <div
            v-for="(rel, idx) in manualReleases"
            :key="rel.id"
            :class="[
              'space-y-3 rounded-2xl border p-4',
              rel.isDeprecated
                ? 'border-error/40 bg-error/5'
                : 'border-default bg-muted/30',
            ]"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 text-xs font-extrabold text-highlighted">
                <PlatformIcon :platform="rel.platform" class="size-4 text-primary" />
                <span>Manual File #{{ idx + 1 }}</span>
                <UBadge
                  v-if="rel.isPrerelease"
                  color="warning"
                  variant="subtle"
                  size="xs"
                  label="Pre-release"
                />
                <UBadge
                  v-if="rel.isDeprecated"
                  color="error"
                  variant="subtle"
                  size="xs"
                  label="Deprecated"
                />
              </div>
              <UButton
                size="xs"
                color="error"
                variant="ghost"
                icon="i-lucide-trash-2"
                @click="manualReleases = manualReleases.filter((_, i) => i !== idx)"
              />
            </div>

            <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              <USelect
                v-model="rel.platform"
                :items="platformSelectItems"
                value-key="value"
                size="sm"
              />
              <USelect
                v-model="rel.fileFormat"
                :items="formatSelectItems"
                value-key="value"
                size="sm"
              />
              <USelect
                v-model="rel.arch"
                :items="archSelectItems"
                value-key="value"
                size="sm"
              />
              <UInput v-model="rel.edition" size="sm" placeholder="Standard / Lite" />
              <UInput
                v-model="rel.version"
                size="sm"
                placeholder="1.0.0"
                class="font-mono"
              />
            </div>

            <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <UInput
                v-model="rel.fileName"
                size="sm"
                placeholder="app-v1.0.0.apk"
                class="font-mono"
              />
              <UInput
                v-model="rel.fileSize"
                size="sm"
                placeholder="28.4 MB"
                class="font-mono"
              />
              <UInput
                v-model="rel.sha256"
                size="sm"
                placeholder="Optional SHA-256"
                class="font-mono"
              />
            </div>

            <UInput
              v-model="rel.downloadUrl"
              size="sm"
              placeholder="https://... direct file URL"
              class="font-mono"
            />

            <div class="flex flex-wrap items-center gap-4 rounded-xl border border-default bg-elevated px-3 py-2">
              <UCheckbox
                v-model="rel.isPrerelease"
                color="warning"
                label="Pre-release (beta / preview)"
              />
              <UCheckbox
                v-model="rel.isDeprecated"
                color="error"
                label="Deprecated (block downloads)"
              />
            </div>

            <UInput
              v-if="rel.isDeprecated"
              v-model="rel.deprecationReason"
              size="sm"
              placeholder="Optional deprecation reason..."
            />
          </div>

          <!-- Shared Version Release Notes -->
          <div
            v-if="manualReleases.length > 0"
            class="space-y-2.5 rounded-2xl border border-default bg-muted/30 p-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-extrabold text-highlighted">
                Shared Version Release Notes
              </span>
              <div class="flex items-center gap-2">
                <UInput
                  v-model="noteVersionDraft"
                  size="xs"
                  placeholder="1.0.0"
                  class="w-24 font-mono"
                />
                <UButton
                  size="xs"
                  color="neutral"
                  variant="outline"
                  :label="notePreview ? 'Edit' : 'Preview'"
                  @click="notePreview = !notePreview"
                />
              </div>
            </div>

            <div v-if="notePreview" class="rounded-xl border border-default bg-elevated p-3.5">
              <MarkdownViewer
                :content="releaseNotes[noteVersionDraft.trim()] || ''"
              />
            </div>
            <UTextarea
              v-else
              :model-value="releaseNotes[noteVersionDraft.trim()] || ''"
              :rows="4"
              placeholder="### What's New&#10;- Faster startup"
              class="font-mono"
              @update:model-value="(v) => updateReleaseNoteForDraft(String(v || ''))"
            />
          </div>
        </div>
      </UCard>

      <!-- ==================== STEP 4 ==================== -->
      <UCard v-if="step === 4" class="ring-1 ring-primary/40" :ui="{ body: 'space-y-5 p-5 sm:p-6' }">
        <div>
          <div class="text-[10px] font-extrabold uppercase tracking-wider text-primary">
            Step 4 of 4 — Ready to Launch
          </div>
          <h2 class="mt-0.5 text-lg font-black text-highlighted">
            Review &amp; Publish Confirmation
          </h2>
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div class="rounded-2xl border border-default bg-muted/30 p-4 lg:col-span-5">
            <div class="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted">
              Storefront Preview
            </div>
            <div class="space-y-3 rounded-xl border border-default bg-elevated p-4">
              <div class="flex items-start gap-3">
                <AppIconBadge
                  :name="name"
                  :accent="accent"
                  :icon="icon.trim() || null"
                  :icon-svg="iconSvg.trim() || null"
                  size="md"
                />
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-sm font-black text-highlighted">{{ name }}</span>
                    <UBadge color="primary" variant="subtle" size="xs" :label="category" />
                  </div>
                  <p class="mt-1 text-xs text-muted">{{ tagline }}</p>
                </div>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <UBadge
                  v-for="p in availablePlatforms"
                  :key="p"
                  color="neutral"
                  variant="soft"
                  size="xs"
                  :label="PLATFORM_MAP[p].shortLabel"
                />
              </div>
            </div>
          </div>

          <div class="space-y-2 rounded-2xl border border-default bg-muted/30 p-4 text-xs lg:col-span-7">
            <div class="flex justify-between gap-2">
              <span class="text-muted">Live GitHub Auto-Fetch</span>
              <span class="font-bold text-info">
                {{ syncEnabled && normalizedSyncRepo ? normalizedSyncRepo : "Disabled" }}
              </span>
            </div>
            <div v-if="syncEnabled && normalizedSyncRepo" class="flex justify-between gap-2">
              <span class="text-muted">Releases &amp; Pre-releases</span>
              <span class="font-bold text-highlighted">
                {{ syncMaxReleases === 0 ? "All releases" : `Up to ${syncMaxReleases}` }} ·
                {{ syncPrereleases ? "Pre-releases ON" : "Stable only" }}
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-muted">Manual Files</span>
              <span class="font-bold text-highlighted">{{ manualReleases.length }}</span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-muted">Deprecated Rules</span>
              <span
                :class="
                  deprecatedVersions.length + manualDeprecatedCount > 0
                    ? 'font-bold text-error'
                    : 'text-muted'
                "
              >
                {{ deprecatedVersions.length }} rule(s) · {{ manualDeprecatedCount }} file(s)
              </span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="text-muted">Latest Release Policy</span>
              <span class="font-bold text-primary">Single newest stable only</span>
            </div>
          </div>
        </div>
      </UCard>

      <!-- Footer Step Navigation -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <UButton
            v-if="step > 1"
            color="neutral"
            variant="outline"
            icon="i-lucide-arrow-left"
            label="Previous Step"
            @click="
              stepNotice = null;
              step = (step - 1) as 1 | 2 | 3 | 4;
            "
          />
          <UButton
            v-else
            to="/studio"
            color="neutral"
            variant="outline"
            label="Cancel"
          />
        </div>

        <UButton
          v-if="step < 4"
          color="primary"
          size="lg"
          trailing-icon="i-lucide-arrow-right"
          :label="`Continue to Step ${step + 1}`"
          @click="handleNext"
        />
        <UButton
          v-else
          color="primary"
          size="lg"
          :loading="saving"
          :icon="isEdit ? 'i-lucide-save' : 'i-lucide-rocket'"
          :label="
            saving
              ? 'Saving...'
              : isEdit
                ? 'Save App Changes'
                : 'Publish App Now'
          "
          @click="handlePublish"
        />
      </div>
    </template>
  </div>
</template>
