<script setup lang="ts">
import type { AccordionItem } from "@nuxt/ui";
import type {
  ApkAppDTO,
  FileFormat,
  PlatformId,
  ReleaseBuildDTO,
} from "../../../../shared/types/apk";
import {
  PLATFORM_MAP,
  compareVersionsDesc,
  formatExtLabel,
  pickBestReleaseForPlatform,
  versionMatchesDeprecationRule,
} from "../../../../shared/utils/platforms";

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

const route = useRoute();
const router = useRouter();
const toast = useToast();
const { user, detectedOs, osReady } = useApkAuth();

const slug = computed(() =>
  decodeURIComponent(String(route.params.slug || ""))
);

const app = ref<ApkAppDTO | null>(null);
const loading = ref(true);
const notFound = ref(false);
const syncing = ref(false);
const mutatingDepKey = ref<string | null>(null);
const showDepManager = ref(false);

const selectedTab = ref<"all" | PlatformId>("all");
const selectedChannel = ref<"all" | "stable" | "prerelease" | "deprecated">(
  "all"
);
const selectedEdition = ref<string>("all");
const selectedFormat = ref<"all" | FileFormat>("all");
const releaseSearch = ref("");
const openAccordions = ref<string[]>([]);
const expandedChecksumId = ref<string | null>(null);

const qrModalOpen = ref(false);
const qrTarget = ref<{ fileName: string; downloadUrl: string }>({
  fileName: "",
  downloadUrl: "",
});

async function loadApp() {
  loading.value = true;
  notFound.value = false;
  try {
    const data = await $fetch<{ app: ApkAppDTO }>(
      `/api/apps/${encodeURIComponent(slug.value)}`
    );
    app.value = data.app || null;
    if (!app.value) notFound.value = true;
  } catch {
    app.value = null;
    notFound.value = true;
  } finally {
    loading.value = false;
  }
}

watch(
  slug,
  () => {
    void loadApp();
  },
  { immediate: true }
);

// Auto-open version accordion from ?version= deep link
watch(
  () => [route.query.version, app.value?.slug],
  ([ver]) => {
    if (ver) {
      const clean = String(ver).replace(/^v/i, "").trim();
      if (clean && !openAccordions.value.includes(clean)) {
        openAccordions.value = [...openAccordions.value, clean];
      }
    }
  },
  { immediate: true }
);

function startDownload(rel: ReleaseBuildDTO) {
  if (!app.value) return;
  if (rel.isDeprecated) {
    toast.add({
      title: "Download Blocked",
      description:
        rel.deprecationReason ||
        `Version v${rel.version} is deprecated and cannot be downloaded.`,
      color: "error",
      icon: "i-lucide-ban",
    });
    return;
  }
  const url = `/api/download?app=${encodeURIComponent(app.value.slug)}&release=${encodeURIComponent(rel.id)}`;
  if (!user.value) {
    const nextUrl = `/app/${encodeURIComponent(app.value.slug)}?release=${encodeURIComponent(rel.id)}&autoDownload=1`;
    void router.push(`/sign-in?next=${encodeURIComponent(nextUrl)}`);
    return;
  }
  window.location.href = url;
}

function openQr(rel: ReleaseBuildDTO) {
  if (!app.value || rel.isDeprecated) return;
  const origin = import.meta.client ? window.location.origin : "";
  qrTarget.value = {
    fileName: rel.fileName,
    downloadUrl: `${origin}/api/download?app=${encodeURIComponent(app.value.slug)}&release=${encodeURIComponent(rel.id)}`,
  };
  qrModalOpen.value = true;
}

async function copyShareLink(version?: string) {
  if (!import.meta.client || !app.value) return;
  const base = `${window.location.origin}/app/${encodeURIComponent(app.value.slug)}`;
  const url = version ? `${base}?version=${encodeURIComponent(version)}` : base;
  try {
    await navigator.clipboard.writeText(url);
    toast.add({
      title: "Link Copied",
      description: version
        ? `Direct link to v${version} copied.`
        : "App page URL copied to clipboard.",
      color: "success",
      icon: "i-lucide-check",
    });
  } catch {
    /* ignore */
  }
}

async function copySha(sha: string) {
  if (!import.meta.client) return;
  try {
    await navigator.clipboard.writeText(sha);
    toast.add({
      title: "SHA-256 Copied",
      description: `${sha.slice(0, 20)}...`,
      color: "success",
      icon: "i-lucide-check",
    });
  } catch {
    /* ignore */
  }
}

async function handleForceSync() {
  if (!app.value || !user.value?.isAdmin) return;
  syncing.value = true;
  try {
    const res = await $fetch<{ fileCount: number }>("/api/admin/sync", {
      method: "POST",
      body: { slug: app.value.slug },
    });
    await loadApp();
    toast.add({
      title: "GitHub Sync Refreshed",
      description: `Loaded ${res.fileCount} build(s) across all releases.`,
      color: "success",
      icon: "i-lucide-refresh-cw",
    });
  } catch {
    toast.add({
      title: "Sync Failed",
      description: "Could not refresh GitHub releases.",
      color: "error",
    });
  } finally {
    syncing.value = false;
  }
}

async function handleSaveDeprecationRules(nextRules: string[]) {
  if (!app.value || !user.value?.isAdmin) return;
  mutatingDepKey.value = "rules-bulk";
  try {
    await $fetch("/api/admin/apps", {
      method: "PATCH",
      body: {
        slug: app.value.slug,
        deprecatedVersions: nextRules,
      },
    });
    await loadApp();
    toast.add({
      title: "Deprecation Rules Updated",
      description:
        nextRules.length > 0
          ? `Active blocks: ${nextRules.map((r) => `v${r}`).join(", ")}`
          : "All version deprecation rules cleared.",
      color: "success",
      icon: "i-lucide-shield-check",
    });
  } catch {
    toast.add({
      title: "Update Failed",
      description: "Could not save deprecation rules.",
      color: "error",
    });
  } finally {
    mutatingDepKey.value = null;
  }
}

async function handleToggleDeprecated(opts: {
  type: "version" | "file";
  target: string;
  currentlyDeprecated: boolean;
  label: string;
}) {
  if (!app.value || !user.value?.isAdmin) return;
  const { type, target, currentlyDeprecated, label } = opts;
  let reason: string | null = null;
  if (!currentlyDeprecated && import.meta.client) {
    const entered = window.prompt(
      `Mark ${label} as Deprecated?\nUsers will NOT be able to download it.\n\nOptional reason (leave blank for default):`,
      ""
    );
    if (entered === null) return;
    reason = entered.trim() || null;
  }

  mutatingDepKey.value = `${type}:${target}`;
  try {
    const nextVersions = new Set(app.value.deprecatedVersions || []);
    const nextIds = new Set(app.value.deprecatedReleaseIds || []);
    const nextReasons: Record<string, string> = {
      ...(app.value.deprecationReasons || {}),
    };

    if (type === "version") {
      if (currentlyDeprecated) {
        for (const v of Array.from(nextVersions)) {
          if (v.toLowerCase() === target.toLowerCase()) nextVersions.delete(v);
        }
        delete nextReasons[target];
      } else {
        nextVersions.add(target);
        if (reason) nextReasons[target] = reason;
      }
    } else {
      if (currentlyDeprecated) {
        nextIds.delete(target);
        delete nextReasons[target];
      } else {
        nextIds.add(target);
        if (reason) nextReasons[target] = reason;
      }
    }

    await $fetch("/api/admin/apps", {
      method: "PATCH",
      body: {
        slug: app.value.slug,
        deprecatedVersions: Array.from(nextVersions),
        deprecatedReleaseIds: Array.from(nextIds),
        deprecationReasons: nextReasons,
      },
    });
    await loadApp();
    toast.add({
      title: currentlyDeprecated ? "Restored" : "Marked Deprecated",
      description: currentlyDeprecated
        ? `${label} downloads are enabled again.`
        : `${label} downloads are now blocked.`,
      color: currentlyDeprecated ? "success" : "warning",
    });
  } catch {
    toast.add({
      title: "Action Failed",
      description: "Could not update deprecation status.",
      color: "error",
    });
  } finally {
    mutatingDepKey.value = null;
  }
}

const activePlatformForPrimary = computed<PlatformId>(() => {
  if (selectedTab.value !== "all") return selectedTab.value;
  if (osReady.value && app.value?.availablePlatforms.includes(detectedOs.value)) {
    return detectedOs.value;
  }
  return app.value?.availablePlatforms[0] || "android";
});

const primaryBuild = computed(() => {
  if (!app.value) return null;
  return (
    pickBestReleaseForPlatform(
      app.value.releases,
      activePlatformForPrimary.value,
      selectedEdition.value === "all" ? null : selectedEdition.value
    ) ||
    app.value.releases.find((r) => !r.isDeprecated) ||
    null
  );
});

const availableEditions = computed(() => {
  if (!app.value) return [];
  return Array.from(
    new Set(app.value.releases.map((r) => r.edition || "Standard"))
  );
});

const availableFormats = computed(() => {
  if (!app.value) return [];
  return Array.from(new Set(app.value.releases.map((r) => r.fileFormat)));
});

const allVersionGroups = computed<VersionGroup[]>(() => {
  if (!app.value) return [];
  const filteredFiles = app.value.releases.filter((r) => {
    if (selectedTab.value !== "all" && r.platform !== selectedTab.value) {
      return false;
    }
    if (
      selectedEdition.value !== "all" &&
      (r.edition || "Standard") !== selectedEdition.value
    ) {
      return false;
    }
    if (selectedFormat.value !== "all" && r.fileFormat !== selectedFormat.value) {
      return false;
    }
    return true;
  });

  const map = new Map<string, VersionGroup>();
  for (const rel of filteredFiles) {
    const ver = rel.version || "1.0.0";
    let grp = map.get(ver);
    if (!grp) {
      const sharedNotes = app.value.releaseNotes?.[ver] || rel.changelog || "";
      grp = {
        version: ver,
        createdAt: rel.createdAt,
        isLatest: false,
        isPrerelease: rel.isPrerelease,
        isDeprecated: false,
        deprecationReason:
          app.value.deprecationReasons?.[ver] || rel.deprecationReason || null,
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
    const versionMarkedDeprecated = (app.value?.deprecatedVersions || []).some(
      (rule) => versionMatchesDeprecationRule(g.version, rule)
    );
    const isDeprecated = allFilesDeprecated || versionMarkedDeprecated;
    return {
      ...g,
      isDeprecated,
      // Strictly enforce: ONLY newest stable non-deprecated release is Latest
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
});

const channelCounts = computed(() => {
  let stable = 0;
  let prerelease = 0;
  let deprecated = 0;
  for (const g of allVersionGroups.value) {
    if (g.isDeprecated) deprecated++;
    else if (g.isPrerelease) prerelease++;
    else stable++;
  }
  return {
    all: allVersionGroups.value.length,
    stable,
    prerelease,
    deprecated,
  };
});

const visibleGroups = computed(() => {
  const q = releaseSearch.value.trim().toLowerCase();
  return allVersionGroups.value.filter((g) => {
    if (selectedChannel.value === "stable" && (g.isPrerelease || g.isDeprecated)) {
      return false;
    }
    if (selectedChannel.value === "prerelease" && !g.isPrerelease) {
      return false;
    }
    if (selectedChannel.value === "deprecated" && !g.isDeprecated) {
      return false;
    }
    if (q) {
      const hay = [
        g.version,
        g.notes,
        ...g.files.map((f) => `${f.fileName} ${f.edition} ${f.fileFormat}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

// Strictly ONE Latest release (expanded current layout)
const latestGroup = computed<VersionGroup | null>(
  () => visibleGroups.value.find((g) => g.isLatest) || null
);

// ALL older / previous / pre-release / deprecated versions in UAccordion
const olderGroups = computed<VersionGroup[]>(() =>
  visibleGroups.value.filter((g) => !g.isLatest)
);

const olderAccordionItems = computed<
  Array<AccordionItem & { group: VersionGroup }>
>(() =>
  olderGroups.value.map((g) => ({
    value: g.version,
    label: `v${g.version}`,
    icon: g.isDeprecated
      ? "i-lucide-ban"
      : g.isPrerelease
        ? "i-lucide-flask-conical"
        : "i-lucide-archive",
    group: g,
  }))
);

function expandAllOlder() {
  openAccordions.value = olderGroups.value.map((g) => g.version);
}

function collapseAllOlder() {
  openAccordions.value = [];
}

function formatShortDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Loading -->
    <div v-if="loading" class="space-y-4">
      <USkeleton class="h-44 rounded-2xl" />
      <USkeleton class="h-64 rounded-2xl" />
    </div>

    <!-- Not Found -->
    <UCard v-else-if="notFound || !app" class="mx-auto mt-10 max-w-md py-10 text-center">
      <div class="flex flex-col items-center gap-3">
        <UIcon name="i-lucide-package-x" class="size-10 text-warning" />
        <h1 class="text-lg font-black text-highlighted">App Not Found</h1>
        <p class="text-xs text-muted">
          The app you are looking for does not exist or is unpublished.
        </p>
        <UButton to="/" color="primary" icon="i-lucide-arrow-left" label="Back to Store" />
      </div>
    </UCard>

    <!-- Main App Detail -->
    <template v-else>
      <!-- Breadcrumb + Admin Actions -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <UButton
          to="/"
          color="neutral"
          variant="ghost"
          size="xs"
          icon="i-lucide-arrow-left"
          label="Back to Store"
        />
        <div v-if="user?.isAdmin" class="flex flex-wrap items-center gap-2">
          <UButton
            v-if="app.githubSync?.enabled"
            size="xs"
            color="info"
            variant="soft"
            icon="i-lucide-refresh-cw"
            :loading="syncing"
            label="Sync GitHub Now"
            @click="handleForceSync"
          />
          <UButton
            :to="`/app/${encodeURIComponent(app.slug)}/edit`"
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-pencil"
            label="Edit App"
          />
        </div>
      </div>

      <!-- Hero Card -->
      <UCard :ui="{ body: 'p-5 sm:p-7' }">
        <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div class="flex items-start gap-4">
            <AppIconBadge
              :name="app.name"
              :accent="app.accent"
              :icon="app.icon"
              :icon-svg="app.iconSvg"
              size="lg"
            />
            <div class="min-w-0 space-y-2">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-2xl font-black tracking-tight text-highlighted sm:text-3xl">
                  {{ app.name }}
                </h1>
                <UBadge color="neutral" variant="soft" :label="app.category" />
                <UBadge
                  v-if="app.featured"
                  color="warning"
                  variant="subtle"
                  icon="i-lucide-star"
                  label="Featured"
                />
                <UBadge
                  v-if="app.githubSync?.enabled"
                  color="info"
                  variant="subtle"
                  icon="i-lucide-refresh-cw"
                  label="GitHub Live Sync"
                />
              </div>

              <p class="max-w-2xl text-sm leading-relaxed text-muted">
                {{ app.tagline }}
              </p>

              <div class="flex flex-wrap items-center gap-3 text-xs text-muted">
                <span class="inline-flex items-center gap-1 font-semibold">
                  <UIcon name="i-lucide-download" class="size-3.5 text-primary" />
                  {{ app.totalDownloads.toLocaleString() }} downloads
                </span>
                <span>·</span>
                <span>{{ allVersionGroups.length }} release(s)</span>
                <template v-if="app.websiteUrl">
                  <span>·</span>
                  <a
                    :href="app.websiteUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    Website
                    <UIcon name="i-lucide-external-link" class="size-3" />
                  </a>
                </template>
                <template v-if="app.githubUrl">
                  <span>·</span>
                  <a
                    :href="app.githubUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1 font-semibold text-highlighted hover:underline"
                  >
                    GitHub
                    <UIcon name="i-lucide-external-link" class="size-3" />
                  </a>
                </template>
              </div>
            </div>
          </div>

          <!-- Primary CTA -->
          <div class="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end">
            <UButton
              v-if="primaryBuild"
              color="primary"
              size="lg"
              icon="i-lucide-download"
              class="font-extrabold shadow-md shadow-primary/20"
              @click="startDownload(primaryBuild)"
            >
              Download
              {{ primaryBuild.isLatest ? "Latest" : primaryBuild.isPrerelease ? "Pre-release" : "Build" }}
              · v{{ primaryBuild.version }}
              ({{ formatExtLabel(primaryBuild.fileFormat) }})
            </UButton>
            <UButton
              v-else
              color="neutral"
              variant="subtle"
              size="lg"
              icon="i-lucide-ban"
              label="No Active Downloadable Build"
              disabled
            />

            <div class="flex items-center gap-2">
              <UButton
                v-if="primaryBuild"
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-qr-code"
                label="QR Code"
                @click="openQr(primaryBuild)"
              />
              <UButton
                color="neutral"
                variant="outline"
                size="sm"
                icon="i-lucide-share-2"
                label="Share"
                @click="copyShareLink()"
              />
            </div>
          </div>
        </div>
      </UCard>

      <!-- Screenshots -->
      <div
        v-if="app.screenshots && app.screenshots.length > 0"
        class="flex gap-3 overflow-x-auto pb-1"
      >
        <img
          v-for="(shot, i) in app.screenshots"
          :key="shot"
          :src="shot"
          :alt="`${app.name} screenshot ${i + 1}`"
          class="h-52 w-auto shrink-0 rounded-2xl border border-default object-cover shadow-sm"
        />
      </div>

      <!-- Description -->
      <UCard v-if="app.description" :ui="{ body: 'p-5 sm:p-6' }">
        <div class="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-muted">
          <UIcon name="i-lucide-file-text" class="size-4 text-primary" />
          <span>About {{ app.name }}</span>
        </div>
        <MarkdownViewer :content="app.description" />
      </UCard>

      <!-- Releases Filter & Admin Deprecation Manager -->
      <UCard :ui="{ body: 'space-y-4 p-4 sm:p-5' }">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-layers" class="size-5 text-primary" />
            <h2 class="text-lg font-black tracking-tight text-highlighted">
              Releases &amp; Downloads
            </h2>
            <UBadge
              color="neutral"
              variant="soft"
              :label="`${allVersionGroups.length} versions`"
            />
          </div>

          <div class="w-full sm:w-64">
            <UInput
              v-model="releaseSearch"
              icon="i-lucide-search"
              size="sm"
              placeholder="Search versions or filenames..."
            />
          </div>
        </div>

        <!-- Platform Filter -->
        <div class="flex flex-wrap items-center gap-1.5">
          <UButton
            size="xs"
            :color="selectedTab === 'all' ? 'primary' : 'neutral'"
            :variant="selectedTab === 'all' ? 'soft' : 'outline'"
            label="All Platforms"
            @click="selectedTab = 'all'"
          />
          <UButton
            v-for="plat in app.availablePlatforms"
            :key="plat"
            size="xs"
            :color="selectedTab === plat ? 'primary' : 'neutral'"
            :variant="selectedTab === plat ? 'soft' : 'outline'"
            @click="selectedTab = plat"
          >
            <PlatformIcon :platform="plat" class="size-3.5" />
            <span>{{ PLATFORM_MAP[plat].label }}</span>
          </UButton>
        </div>

        <!-- Release Channel Filter + Edition + Format -->
        <div class="flex flex-wrap items-center gap-4 border-t border-muted pt-3.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-bold uppercase tracking-wider text-muted">
              Channel:
            </span>
            <UButton
              size="xs"
              :color="selectedChannel === 'all' ? 'primary' : 'neutral'"
              :variant="selectedChannel === 'all' ? 'soft' : 'outline'"
              :label="`All (${channelCounts.all})`"
              @click="selectedChannel = 'all'"
            />
            <UButton
              size="xs"
              :color="selectedChannel === 'stable' ? 'primary' : 'neutral'"
              :variant="selectedChannel === 'stable' ? 'soft' : 'outline'"
              icon="i-lucide-check-circle-2"
              :label="`Stable (${channelCounts.stable})`"
              @click="selectedChannel = 'stable'"
            />
            <UButton
              size="xs"
              :color="selectedChannel === 'prerelease' ? 'warning' : 'neutral'"
              :variant="selectedChannel === 'prerelease' ? 'soft' : 'outline'"
              icon="i-lucide-flask-conical"
              :label="`Pre-releases (${channelCounts.prerelease})`"
              @click="selectedChannel = 'prerelease'"
            />
            <UButton
              v-if="channelCounts.deprecated > 0"
              size="xs"
              :color="selectedChannel === 'deprecated' ? 'error' : 'neutral'"
              :variant="selectedChannel === 'deprecated' ? 'soft' : 'outline'"
              icon="i-lucide-ban"
              :label="`Deprecated (${channelCounts.deprecated})`"
              @click="selectedChannel = 'deprecated'"
            />
          </div>

          <div
            v-if="availableEditions.length > 1"
            class="flex flex-wrap items-center gap-1.5"
          >
            <span class="text-[10px] font-bold uppercase tracking-wider text-muted">
              Edition:
            </span>
            <UButton
              size="xs"
              :color="selectedEdition === 'all' ? 'info' : 'neutral'"
              :variant="selectedEdition === 'all' ? 'soft' : 'outline'"
              label="All"
              @click="selectedEdition = 'all'"
            />
            <UButton
              v-for="ed in availableEditions"
              :key="ed"
              size="xs"
              :color="selectedEdition === ed ? 'info' : 'neutral'"
              :variant="selectedEdition === ed ? 'soft' : 'outline'"
              :label="ed"
              @click="selectedEdition = ed"
            />
          </div>

          <div
            v-if="availableFormats.length > 1"
            class="flex flex-wrap items-center gap-1.5"
          >
            <span class="text-[10px] font-bold uppercase tracking-wider text-muted">
              Format:
            </span>
            <UButton
              size="xs"
              :color="selectedFormat === 'all' ? 'primary' : 'neutral'"
              :variant="selectedFormat === 'all' ? 'soft' : 'outline'"
              label="All"
              @click="selectedFormat = 'all'"
            />
            <UButton
              v-for="fmt in availableFormats"
              :key="fmt"
              size="xs"
              :color="selectedFormat === fmt ? 'primary' : 'neutral'"
              :variant="selectedFormat === fmt ? 'soft' : 'outline'"
              :label="formatExtLabel(fmt)"
              @click="selectedFormat = fmt"
            />
          </div>
        </div>

        <!-- Admin Wildcard Deprecation Manager (v1.x / v1.1.x Combobox + Checkboxes) -->
        <div v-if="user?.isAdmin" class="border-t border-muted pt-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UButton
              size="xs"
              :color="showDepManager ? 'error' : 'neutral'"
              :variant="showDepManager ? 'soft' : 'outline'"
              icon="i-lucide-ban"
              :trailing-icon="
                showDepManager ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'
              "
              :label="`Manage Deprecated Versions (v1.x / v1.1.x)${
                (app.deprecatedVersions || []).length > 0
                  ? ` · ${app.deprecatedVersions.length} rule(s)`
                  : ''
              }`"
              @click="showDepManager = !showDepManager"
            />
            <span
              v-if="mutatingDepKey === 'rules-bulk'"
              class="inline-flex items-center gap-1.5 text-xs text-muted"
            >
              <UIcon name="i-lucide-loader-2" class="size-3.5 animate-spin" />
              Saving rules...
            </span>
          </div>

          <div
            v-if="showDepManager"
            class="mt-3 rounded-2xl border border-error/30 bg-error/5 p-4"
          >
            <DeprecationRulePicker
              compact
              :available-versions="allVersionGroups.map((g) => g.version)"
              :model-value="app.deprecatedVersions || []"
              :disabled="mutatingDepKey !== null"
              @update:model-value="(rules) => void handleSaveDeprecationRules(rules)"
            />
          </div>
        </div>
      </UCard>

      <!-- ==================== LATEST RELEASE (EXPANDED CURRENT TYPE) ==================== -->
      <UCard
        v-if="latestGroup"
        class="ring-2 ring-primary/50"
        :ui="{ body: 'space-y-4 p-5 sm:p-6' }"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge
                color="primary"
                variant="solid"
                icon="i-lucide-sparkles"
                label="Latest Release"
              />
              <span class="font-mono text-xl font-black text-highlighted">
                v{{ latestGroup.version }}
              </span>
              <span class="text-xs text-muted">
                · {{ formatShortDate(latestGroup.createdAt) }}
              </span>
            </div>
            <p class="text-xs text-muted">
              Recommended stable build · {{ latestGroup.files.length }} file(s)
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-lucide-link"
              label="Copy Link"
              @click="copyShareLink(latestGroup.version)"
            />
            <UButton
              v-if="user?.isAdmin"
              size="xs"
              color="error"
              variant="soft"
              icon="i-lucide-ban"
              :loading="mutatingDepKey === `version:${latestGroup.version}`"
              label="Deprecate Version"
              @click="
                handleToggleDeprecated({
                  type: 'version',
                  target: latestGroup.version,
                  currentlyDeprecated: false,
                  label: `v${latestGroup.version}`,
                })
              "
            />
          </div>
        </div>

        <!-- Files inside Latest Release -->
        <div class="space-y-2.5">
          <div
            v-for="rel in latestGroup.files"
            :key="rel.id"
            :class="[
              'rounded-xl border p-3.5 transition',
              rel.isDeprecated
                ? 'border-error/35 bg-error/5'
                : 'border-default bg-muted/35 hover:border-primary/40',
            ]"
          >
            <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <PlatformIcon :platform="rel.platform" class="size-4 text-primary" />
                  <span
                    :class="[
                      'truncate font-mono text-xs font-bold text-highlighted sm:text-sm',
                      rel.isDeprecated ? 'line-through opacity-65' : '',
                    ]"
                  >
                    {{ rel.fileName }}
                  </span>
                  <UBadge
                    v-if="rel.edition !== 'Standard'"
                    color="info"
                    variant="subtle"
                    size="xs"
                    :label="rel.edition"
                  />
                  <UBadge
                    color="primary"
                    variant="soft"
                    size="xs"
                    :label="formatExtLabel(rel.fileFormat)"
                  />
                  <UBadge
                    v-if="rel.isDeprecated"
                    color="error"
                    variant="subtle"
                    size="xs"
                    icon="i-lucide-ban"
                    label="Deprecated"
                  />
                </div>
                <div class="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <span>{{ PLATFORM_MAP[rel.platform].label }}</span>
                  <span>·</span>
                  <span>{{ rel.arch }}</span>
                  <span>·</span>
                  <span>{{ rel.fileSize }}</span>
                  <span>·</span>
                  <span>{{ rel.downloadCount }} downloads</span>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <UButton
                  v-if="rel.sha256"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-shield-check"
                  label="SHA-256"
                  @click="
                    expandedChecksumId =
                      expandedChecksumId === rel.id ? null : rel.id
                  "
                />
                <UButton
                  v-if="!rel.isDeprecated"
                  size="xs"
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-qr-code"
                  aria-label="QR Code"
                  @click="openQr(rel)"
                />
                <UButton
                  v-if="user?.isAdmin"
                  size="xs"
                  :color="rel.isDeprecated ? 'success' : 'error'"
                  variant="ghost"
                  :icon="rel.isDeprecated ? 'i-lucide-rotate-ccw' : 'i-lucide-ban'"
                  :loading="mutatingDepKey === `file:${rel.id}`"
                  :label="rel.isDeprecated ? 'Restore' : 'Deprecate'"
                  @click="
                    handleToggleDeprecated({
                      type: 'file',
                      target: rel.id,
                      currentlyDeprecated: rel.isDeprecated,
                      label: rel.fileName,
                    })
                  "
                />
                <UButton
                  v-if="!rel.isDeprecated"
                  size="sm"
                  color="primary"
                  icon="i-lucide-download"
                  label="Download"
                  @click="startDownload(rel)"
                />
                <UButton
                  v-else
                  size="sm"
                  color="error"
                  variant="subtle"
                  icon="i-lucide-ban"
                  label="Deprecated · Blocked"
                  disabled
                />
              </div>
            </div>

            <div v-if="rel.sha256 && expandedChecksumId === rel.id" class="mt-3 space-y-2">
              <div class="flex items-center justify-between gap-2 rounded-lg border border-default bg-elevated px-3 py-1.5 font-mono text-[11px]">
                <span class="truncate text-muted">{{ rel.sha256 }}</span>
                <UButton
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-copy"
                  label="Copy"
                  @click="copySha(rel.sha256)"
                />
              </div>
              <ChecksumVerifier
                :expected-sha256="rel.sha256"
                :file-name="rel.fileName"
              />
            </div>
          </div>
        </div>

        <!-- Release Notes -->
        <div
          v-if="latestGroup.notes"
          class="rounded-xl border border-muted bg-muted/30 p-4"
        >
          <div class="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-muted">
            Release Notes · v{{ latestGroup.version }}
          </div>
          <MarkdownViewer :content="latestGroup.notes" />
        </div>
      </UCard>

      <!-- ==================== OLDER / PREVIOUS / PRE-RELEASE / DEPRECATED ACCORDION ==================== -->
      <section v-if="olderGroups.length > 0" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-archive" class="size-4 text-muted" />
            <h3 class="text-sm font-extrabold uppercase tracking-wider text-muted">
              Previous, Pre-release &amp; Older Versions ({{ olderGroups.length }})
            </h3>
          </div>
          <div class="flex items-center gap-1.5">
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              label="Expand All"
              @click="expandAllOlder"
            />
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              label="Collapse All"
              @click="collapseAllOlder"
            />
          </div>
        </div>

        <UAccordion
          v-model="openAccordions"
          type="multiple"
          :items="olderAccordionItems"
          :ui="{
            root: 'space-y-2.5',
            item: 'overflow-hidden rounded-2xl border border-default bg-elevated px-4',
            trigger: 'py-3.5 cursor-pointer',
            content: 'pb-4',
          }"
        >
          <template #default="{ item }">
            <div class="flex flex-1 flex-wrap items-center justify-between gap-2 pr-2">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  :class="[
                    'font-mono text-sm font-black',
                    item.group.isDeprecated
                      ? 'text-error line-through'
                      : 'text-highlighted',
                  ]"
                >
                  v{{ item.group.version }}
                </span>
                <UBadge
                  v-if="item.group.isDeprecated"
                  color="error"
                  variant="subtle"
                  size="xs"
                  icon="i-lucide-ban"
                  label="Deprecated · Blocked"
                />
                <UBadge
                  v-else-if="item.group.isPrerelease"
                  color="warning"
                  variant="subtle"
                  size="xs"
                  icon="i-lucide-flask-conical"
                  label="Pre-release"
                />
                <UBadge
                  v-else
                  color="neutral"
                  variant="soft"
                  size="xs"
                  label="Previous"
                />
              </div>

              <span class="text-xs text-muted">
                {{ item.group.files.length }} file(s) ·
                {{ formatShortDate(item.group.createdAt) }}
              </span>
            </div>
          </template>

          <template #body="{ item }">
            <div class="space-y-3 border-t border-muted pt-3.5">
              <!-- Deprecated Warning Banner -->
              <UAlert
                v-if="item.group.isDeprecated"
                color="error"
                variant="soft"
                icon="i-lucide-shield-alert"
                title="Deprecated Version — Downloads Blocked"
                :description="
                  item.group.deprecationReason ||
                  'This version is deprecated and cannot be downloaded. Please use the Latest release instead.'
                "
              />

              <!-- Version-level Actions -->
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-[11px] font-semibold text-muted">
                  Released {{ formatShortDate(item.group.createdAt) }}
                </span>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UButton
                    size="xs"
                    color="neutral"
                    variant="ghost"
                    icon="i-lucide-link"
                    label="Copy Link"
                    @click="copyShareLink(item.group.version)"
                  />
                  <UButton
                    v-if="user?.isAdmin"
                    size="xs"
                    :color="item.group.isDeprecated ? 'success' : 'error'"
                    variant="soft"
                    :icon="
                      item.group.isDeprecated
                        ? 'i-lucide-rotate-ccw'
                        : 'i-lucide-ban'
                    "
                    :loading="mutatingDepKey === `version:${item.group.version}`"
                    :label="
                      item.group.isDeprecated
                        ? 'Restore Version'
                        : 'Deprecate Version'
                    "
                    @click="
                      handleToggleDeprecated({
                        type: 'version',
                        target: item.group.version,
                        currentlyDeprecated: item.group.isDeprecated,
                        label: `v${item.group.version}`,
                      })
                    "
                  />
                </div>
              </div>

              <!-- Files List -->
              <div class="space-y-2">
                <div
                  v-for="rel in item.group.files"
                  :key="rel.id"
                  :class="[
                    'rounded-xl border p-3',
                    rel.isDeprecated
                      ? 'border-error/30 bg-error/5'
                      : 'border-default bg-muted/35',
                  ]"
                >
                  <div class="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
                    <div class="min-w-0 space-y-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <PlatformIcon
                          :platform="rel.platform"
                          class="size-4 text-primary"
                        />
                        <span
                          :class="[
                            'truncate font-mono text-xs font-bold text-highlighted',
                            rel.isDeprecated ? 'line-through opacity-65' : '',
                          ]"
                        >
                          {{ rel.fileName }}
                        </span>
                        <UBadge
                          v-if="rel.edition !== 'Standard'"
                          color="info"
                          variant="subtle"
                          size="xs"
                          :label="rel.edition"
                        />
                        <UBadge
                          color="neutral"
                          variant="soft"
                          size="xs"
                          :label="formatExtLabel(rel.fileFormat)"
                        />
                      </div>
                      <div class="text-[11px] text-muted">
                        {{ PLATFORM_MAP[rel.platform].shortLabel }} ·
                        {{ rel.arch }} · {{ rel.fileSize }} ·
                        {{ rel.downloadCount }} downloads
                      </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5">
                      <UButton
                        v-if="rel.sha256"
                        size="xs"
                        color="neutral"
                        variant="ghost"
                        icon="i-lucide-shield-check"
                        label="SHA-256"
                        @click="
                          expandedChecksumId =
                            expandedChecksumId === rel.id ? null : rel.id
                        "
                      />
                      <UButton
                        v-if="!rel.isDeprecated"
                        size="xs"
                        color="neutral"
                        variant="outline"
                        icon="i-lucide-qr-code"
                        aria-label="QR Code"
                        @click="openQr(rel)"
                      />
                      <UButton
                        v-if="user?.isAdmin"
                        size="xs"
                        :color="rel.isDeprecated ? 'success' : 'error'"
                        variant="ghost"
                        :icon="
                          rel.isDeprecated
                            ? 'i-lucide-rotate-ccw'
                            : 'i-lucide-ban'
                        "
                        :loading="mutatingDepKey === `file:${rel.id}`"
                        :label="rel.isDeprecated ? 'Restore' : 'Deprecate'"
                        @click="
                          handleToggleDeprecated({
                            type: 'file',
                            target: rel.id,
                            currentlyDeprecated: rel.isDeprecated,
                            label: rel.fileName,
                          })
                        "
                      />
                      <UButton
                        v-if="!rel.isDeprecated"
                        size="xs"
                        color="primary"
                        variant="soft"
                        icon="i-lucide-download"
                        label="Download"
                        @click="startDownload(rel)"
                      />
                      <UButton
                        v-else
                        size="xs"
                        color="error"
                        variant="subtle"
                        icon="i-lucide-ban"
                        label="Blocked"
                        disabled
                      />
                    </div>
                  </div>

                  <div
                    v-if="rel.sha256 && expandedChecksumId === rel.id"
                    class="mt-2.5"
                  >
                    <ChecksumVerifier
                      :expected-sha256="rel.sha256"
                      :file-name="rel.fileName"
                    />
                  </div>
                </div>
              </div>

              <!-- Notes -->
              <div
                v-if="item.group.notes"
                class="rounded-xl border border-muted bg-muted/25 p-3.5"
              >
                <MarkdownViewer :content="item.group.notes" />
              </div>
            </div>
          </template>
        </UAccordion>
      </section>

      <!-- Empty Filter State -->
      <UCard
        v-if="!latestGroup && olderGroups.length === 0"
        class="py-10 text-center"
      >
        <div class="flex flex-col items-center gap-2">
          <UIcon name="i-lucide-filter-x" class="size-8 text-muted" />
          <div class="text-sm font-bold text-highlighted">
            No releases match your current filters
          </div>
          <UButton
            size="xs"
            color="primary"
            variant="soft"
            label="Show All Releases"
            @click="
              selectedTab = 'all';
              selectedChannel = 'all';
              selectedEdition = 'all';
              selectedFormat = 'all';
              releaseSearch = '';
            "
          />
        </div>
      </UCard>

      <QrDownloadModal
        v-model:open="qrModalOpen"
        :app-name="app.name"
        :file-name="qrTarget.fileName"
        :download-url="qrTarget.downloadUrl"
      />
    </template>
  </div>
</template>
