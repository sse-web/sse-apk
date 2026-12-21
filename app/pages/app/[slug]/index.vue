<script setup lang="ts">
import type {
  ApkAppDTO,
  PlatformId,
  ReleaseBuildDTO,
} from "../../../../shared/types/apk";
import {
  PLATFORM_MAP,
  compareVersionsDesc,
  formatExtLabel,
  pickBestReleaseForPlatform,
} from "../../../../shared/utils/platforms";

interface VersionGroup {
  version: string;
  createdAt: string;
  changelog: string;
  isLatest: boolean;
  isPrerelease: boolean;
  isDeprecated: boolean;
  releases: ReleaseBuildDTO[];
}

const route = useRoute();
const toast = useToast();
const { user, detectedOs } = useApkAuth();
const { isBento, isLinear, isExpressive } = useUiTheme();

const slug = computed(() => String(route.params.slug || ""));

const { data, pending, error, refresh } = await useFetch<{ app: ApkAppDTO }>(
  () => `/api/apps/${encodeURIComponent(slug.value)}`,
  {
    watch: [slug],
  }
);

const app = computed(() => data.value?.app || null);

const selectedPlatform = ref<PlatformId | "all">("all");
const selectedEdition = ref<string>("all");
const channelFilter = ref<"all" | "stable" | "prerelease" | "deprecated">("all");
const releaseSearch = ref("");
const openAccordionValues = ref<string[]>([]);

const qrRelease = ref<ReleaseBuildDTO | null>(null);
const qrOpen = computed({
  get: () => Boolean(qrRelease.value),
  set: (v: boolean) => {
    if (!v) qrRelease.value = null;
  },
});

const syncing = ref(false);
const deprecateModalOpen = ref(false);
const savingDeprecated = ref(false);
const draftDeprecatedRules = ref<string[]>([]);

watch(
  app,
  (val) => {
    if (val) {
      draftDeprecatedRules.value = [...(val.deprecatedVersions || [])];
    }
  },
  { immediate: true }
);

const availablePlatforms = computed<PlatformId[]>(() => {
  if (!app.value) return [];
  const set = new Set<PlatformId>();
  for (const r of app.value.releases) set.add(r.platform);
  return Array.from(set);
});

const availableEditions = computed<string[]>(() => {
  if (!app.value) return [];
  const set = new Set<string>();
  for (const r of app.value.releases) {
    if (r.edition) set.add(r.edition);
  }
  return Array.from(set);
});

const primaryDownload = computed<ReleaseBuildDTO | null>(() => {
  if (!app.value) return null;
  const targetOs =
    selectedPlatform.value === "all" ? detectedOs.value : selectedPlatform.value;
  return (
    pickBestReleaseForPlatform(
      app.value.releases,
      targetOs,
      selectedEdition.value === "all" ? null : selectedEdition.value
    ) ||
    app.value.releases.find((r) => r.isLatest && !r.isDeprecated) ||
    app.value.releases.find((r) => !r.isDeprecated) ||
    null
  );
});

const allVersionGroups = computed<VersionGroup[]>(() => {
  if (!app.value) return [];
  const map = new Map<string, VersionGroup>();
  for (const r of app.value.releases) {
    const key = r.version || "0.0.0";
    let g = map.get(key);
    if (!g) {
      g = {
        version: key,
        createdAt: r.createdAt,
        changelog: r.changelog || "",
        isLatest: Boolean(r.isLatest),
        isPrerelease: Boolean(r.isPrerelease),
        isDeprecated: Boolean(r.isDeprecated),
        releases: [],
      };
      map.set(key, g);
    }
    g.releases.push(r);
    if (r.isLatest) g.isLatest = true;
    if (r.isPrerelease) g.isPrerelease = true;
    if (r.isDeprecated) g.isDeprecated = true;
    if (!g.changelog && r.changelog) g.changelog = r.changelog;
    if (r.createdAt > g.createdAt) g.createdAt = r.createdAt;
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.isLatest !== b.isLatest) return a.isLatest ? -1 : 1;
    const cmp = compareVersionsDesc(a.version, b.version);
    if (cmp !== 0) return cmp;
    return b.createdAt.localeCompare(a.createdAt);
  });
});

const allKnownVersions = computed(() =>
  allVersionGroups.value.map((g) => g.version)
);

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

const filteredGroups = computed<VersionGroup[]>(() => {
  const q = releaseSearch.value.trim().toLowerCase();
  return allVersionGroups.value
    .map((g) => {
      if (channelFilter.value === "stable" && (g.isPrerelease || g.isDeprecated)) {
        return null;
      }
      if (channelFilter.value === "prerelease" && (!g.isPrerelease || g.isDeprecated)) {
        return null;
      }
      if (channelFilter.value === "deprecated" && !g.isDeprecated) {
        return null;
      }

      const matchingReleases = g.releases.filter((r) => {
        if (selectedPlatform.value !== "all" && r.platform !== selectedPlatform.value) {
          return false;
        }
        if (selectedEdition.value !== "all" && r.edition !== selectedEdition.value) {
          return false;
        }
        if (q) {
          const hay = `${g.version} ${r.fileName} ${r.edition} ${r.platform} ${r.arch}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (matchingReleases.length === 0) return null;
      return { ...g, releases: matchingReleases };
    })
    .filter((x): x is VersionGroup => Boolean(x));
});

const latestGroup = computed<VersionGroup | null>(
  () =>
    filteredGroups.value.find(
      (g) => g.isLatest && !g.isPrerelease && !g.isDeprecated
    ) || null
);

const olderGroups = computed<VersionGroup[]>(() =>
  filteredGroups.value.filter((g) => g.version !== latestGroup.value?.version)
);

const olderAccordionItems = computed(() =>
  olderGroups.value.map((g) => ({
    value: g.version,
    label: `v${g.version}`,
    group: g,
  }))
);

function expandAllOlder() {
  openAccordionValues.value = olderGroups.value.map((g) => g.version);
}

function collapseAllOlder() {
  openAccordionValues.value = [];
}

function formatDate(iso: string) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function buildDownloadUrl(release: ReleaseBuildDTO) {
  if (!app.value) return "#";
  return `/api/download?slug=${encodeURIComponent(app.value.slug)}&releaseId=${encodeURIComponent(release.id)}`;
}

async function handleShare() {
  if (!app.value || !import.meta.client) return;
  const shareUrl = window.location.href;
  try {
    if (navigator.share) {
      await navigator.share({
        title: `${app.value.name} — SSE APK`,
        text: app.value.tagline || `Download ${app.value.name} on SSE APK`,
        url: shareUrl,
      });
      return;
    }
    await navigator.clipboard.writeText(shareUrl);
    toast.add({
      title: "Link copied",
      description: "App page link copied to clipboard.",
      color: "success",
      icon: "i-lucide-check",
    });
  } catch {
    /* user cancelled */
  }
}

async function handleSyncGitHub() {
  if (!app.value) return;
  syncing.value = true;
  try {
    await $fetch("/api/admin/sync", {
      method: "POST",
      body: { slug: app.value.slug },
    });
    await refresh();
    toast.add({
      title: "GitHub synced",
      description: "Latest releases refreshed from GitHub.",
      color: "success",
      icon: "i-lucide-refresh-cw",
    });
  } catch (err: unknown) {
    toast.add({
      title: "Sync failed",
      description: err instanceof Error ? err.message : "Could not sync GitHub.",
      color: "error",
      icon: "i-lucide-alert-circle",
    });
  } finally {
    syncing.value = false;
  }
}

async function saveDeprecatedRules() {
  if (!app.value) return;
  savingDeprecated.value = true;
  try {
    await $fetch("/api/admin/apps", {
      method: "PATCH",
      body: {
        id: app.value.id,
        deprecatedVersions: draftDeprecatedRules.value,
      },
    });
    await refresh();
    deprecateModalOpen.value = false;
    toast.add({
      title: "Deprecation rules updated",
      description: `${draftDeprecatedRules.value.length} rule(s) active.`,
      color: "success",
      icon: "i-lucide-shield-ban",
    });
  } catch (err: unknown) {
    toast.add({
      title: "Update failed",
      description: err instanceof Error ? err.message : "Could not save rules.",
      color: "error",
    });
  } finally {
    savingDeprecated.value = false;
  }
}

const channelTabs = computed(() => [
  { id: "all" as const, label: "All", count: channelCounts.value.all },
  { id: "stable" as const, label: "Stable", count: channelCounts.value.stable },
  {
    id: "prerelease" as const,
    label: "Pre-release",
    count: channelCounts.value.prerelease,
  },
  {
    id: "deprecated" as const,
    label: "Deprecated",
    count: channelCounts.value.deprecated,
  },
]);
</script>

<template>
  <!-- Loading -->
  <div v-if="pending && !app" class="space-y-4">
    <div class="h-44 animate-pulse rounded-2xl bg-elevated ring-1 ring-default" />
    <div class="h-64 animate-pulse rounded-2xl bg-elevated ring-1 ring-default" />
  </div>

  <!-- Error / Not Found -->
  <div v-else-if="error || !app" class="py-16 text-center">
    <UIcon name="i-lucide-package-x" class="mx-auto size-12 text-muted/60" />
    <h1 class="mt-3 text-xl font-bold text-highlighted">App not found</h1>
    <p class="mt-1 text-sm text-muted">
      {{ error?.message || "This app may have been removed or unpublished." }}
    </p>
    <UButton to="/" color="primary" class="mt-5" icon="i-lucide-arrow-left">
      Back to Store
    </UButton>
  </div>

  <!-- ======================================================================
       MAIN APP PAGE (3 Authentic UI Styles, 100% Shared Logic & API)
       ====================================================================== -->
  <div v-else class="space-y-6">
    <!-- Top Utility Bar: Back + Admin Controls -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <NuxtLink
        to="/"
        class="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-highlighted transition-colors"
      >
        <UIcon name="i-lucide-arrow-left" class="size-4" />
        <span>Store</span>
        <span v-if="isLinear" class="opacity-40">/</span>
        <span v-if="isLinear" class="font-mono text-highlighted">{{ app.slug }}</span>
      </NuxtLink>

      <div v-if="user?.isAdmin" class="flex flex-wrap items-center gap-1.5">
        <UButton
          v-if="app.githubSync?.enabled"
          color="neutral"
          variant="soft"
          size="xs"
          icon="i-lucide-refresh-cw"
          :loading="syncing"
          @click="handleSyncGitHub"
        >
          Sync GitHub
        </UButton>
        <UButton
          color="warning"
          variant="soft"
          size="xs"
          icon="i-lucide-shield-ban"
          @click="deprecateModalOpen = true"
        >
          Deprecated ({{ app.deprecatedVersions?.length || 0 }})
        </UButton>
        <UButton
          :to="`/app/${app.slug}/edit`"
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-pencil"
        >
          Edit
        </UButton>
      </div>
    </div>

    <!-- ====================================================================
         LAYOUT A: LINEAR PRECISION — 2-Column Sticky Sidebar + Timeline
         ==================================================================== -->
    <div
      v-if="isLinear"
      class="grid gap-6 lg:grid-cols-12 lg:items-start"
    >
      <!-- Left Sticky Summary Sidebar -->
      <aside class="space-y-4 lg:col-span-4 lg:sticky lg:top-20">
        <div class="rounded-xl border border-default bg-elevated p-5">
          <div class="flex items-center gap-3.5">
            <AppIconBadge
              :name="app.name"
              :icon-url="app.iconUrl"
              :icon-svg="app.iconSvg"
              :accent-color="app.accentColor"
              size="lg"
            />
            <div class="min-w-0">
              <h1 class="truncate text-xl font-bold tracking-tight text-highlighted">
                {{ app.name }}
              </h1>
              <div class="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-muted">
                <span>{{ primaryDownload ? `v${primaryDownload.version}` : "No builds" }}</span>
                <span>·</span>
                <span>{{ app.category || "SSE App" }}</span>
              </div>
            </div>
          </div>

          <p
            v-if="app.tagline || app.description"
            class="mt-3.5 text-xs leading-relaxed text-muted"
          >
            {{ app.tagline || app.description }}
          </p>

          <!-- High-Contrast Monochrome Primary CTA -->
          <div class="mt-4 space-y-2">
            <a
              v-if="primaryDownload"
              :href="buildDownloadUrl(primaryDownload)"
              class="flex w-full items-center justify-center gap-2 rounded-lg bg-highlighted px-4 py-2.5 text-xs font-semibold text-inverted transition-opacity hover:opacity-90"
            >
              <UIcon name="i-lucide-download" class="size-4" />
              <span>
                Download v{{ primaryDownload.version }} ({{ formatExtLabel(primaryDownload.fileFormat) }})
              </span>
            </a>
            <div
              v-else
              class="flex w-full items-center justify-center gap-2 rounded-lg border border-default bg-muted/60 px-4 py-2.5 text-xs font-medium text-muted"
            >
              <UIcon name="i-lucide-ban" class="size-4" />
              No active builds available
            </div>

            <div class="grid grid-cols-3 gap-1.5">
              <UButton
                v-if="primaryDownload"
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-qr-code"
                block
                @click="qrRelease = primaryDownload"
              >
                QR
              </UButton>
              <UButton
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-share-2"
                block
                @click="handleShare"
              >
                Share
              </UButton>
              <UButton
                v-if="app.repoUrl"
                :to="app.repoUrl"
                target="_blank"
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-github"
                block
              >
                Source
              </UButton>
            </div>
          </div>

          <!-- Monospace Technical Metadata Table -->
          <dl class="mt-5 divide-y divide-default border-t border-default pt-1 text-xs">
            <div class="flex items-center justify-between py-2">
              <dt class="text-muted">Downloads</dt>
              <dd class="font-mono font-medium text-highlighted">{{ app.totalDownloads }}</dd>
            </div>
            <div class="flex items-center justify-between py-2">
              <dt class="text-muted">Versions</dt>
              <dd class="font-mono font-medium text-highlighted">{{ allVersionGroups.length }}</dd>
            </div>
            <div class="flex items-center justify-between py-2">
              <dt class="text-muted">Platforms</dt>
              <dd class="flex items-center gap-1.5">
                <PlatformIcon
                  v-for="p in availablePlatforms"
                  :key="p"
                  :platform="p"
                  class="size-3.5 text-highlighted"
                />
              </dd>
            </div>
            <div v-if="app.githubSync?.enabled" class="flex items-center justify-between py-2">
              <dt class="text-muted">Sync</dt>
              <dd class="inline-flex items-center gap-1.5 font-mono text-emerald-500">
                <span class="size-1.5 rounded-full bg-emerald-500" />
                Live GitHub
              </dd>
            </div>
          </dl>
        </div>
      </aside>

      <!-- Right Column: Underline Tabs + Latest Stable + Accordion Timeline -->
      <div class="space-y-5 lg:col-span-8 min-w-0">
        <!-- Underline Channel Tabs + Search -->
        <div class="flex flex-col gap-3 border-b border-default pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              v-for="tab in channelTabs"
              :key="tab.id"
              type="button"
              class="shrink-0 flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
              :class="
                channelFilter === tab.id
                  ? 'bg-muted text-highlighted'
                  : 'text-muted hover:text-highlighted'
              "
              @click="channelFilter = tab.id"
            >
              <span>{{ tab.label }}</span>
              <span class="font-mono text-[10px] opacity-65">{{ tab.count }}</span>
            </button>
          </div>

          <UInput
            v-model="releaseSearch"
            icon="i-lucide-search"
            placeholder="Filter versions..."
            size="sm"
            class="w-full sm:w-52"
          />
        </div>

        <!-- Platform / Edition Filter Row -->
        <div
          v-if="availablePlatforms.length > 1 || availableEditions.length > 1"
          class="flex flex-wrap items-center gap-2"
        >
          <div v-if="availablePlatforms.length > 1" class="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <UButton
              size="xs"
              :color="selectedPlatform === 'all' ? 'neutral' : 'neutral'"
              :variant="selectedPlatform === 'all' ? 'solid' : 'ghost'"
              @click="selectedPlatform = 'all'"
            >
              All OS
            </UButton>
            <UButton
              v-for="p in availablePlatforms"
              :key="p"
              size="xs"
              color="neutral"
              :variant="selectedPlatform === p ? 'solid' : 'ghost'"
              @click="selectedPlatform = p"
            >
              {{ PLATFORM_MAP[p]?.shortLabel || p }}
            </UButton>
          </div>

          <div v-if="availableEditions.length > 1" class="flex items-center gap-1">
            <UButton
              size="xs"
              color="neutral"
              :variant="selectedEdition === 'all' ? 'soft' : 'ghost'"
              @click="selectedEdition = 'all'"
            >
              All Editions
            </UButton>
            <UButton
              v-for="ed in availableEditions"
              :key="ed"
              size="xs"
              color="neutral"
              :variant="selectedEdition === ed ? 'soft' : 'ghost'"
              @click="selectedEdition = ed"
            >
              {{ ed }}
            </UButton>
          </div>
        </div>

        <!-- Latest Stable Card (Top Emerald Hairline Highlight) -->
        <section
          v-if="latestGroup"
          class="overflow-hidden rounded-xl border border-default border-t-2 border-t-emerald-500 bg-elevated"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-3">
            <div class="flex items-center gap-2">
              <span class="font-mono text-sm font-bold text-highlighted">
                v{{ latestGroup.version }}
              </span>
              <UBadge color="success" variant="soft" size="xs">Latest Stable</UBadge>
            </div>
            <span class="font-mono text-[11px] text-muted">
              {{ formatDate(latestGroup.createdAt) }}
            </span>
          </div>

          <div class="space-y-4 p-4">
            <MarkdownViewer
              v-if="latestGroup.changelog"
              :content="latestGroup.changelog"
            />

            <div class="divide-y divide-default rounded-lg border border-default bg-default/50">
              <div
                v-for="rel in latestGroup.releases"
                :key="rel.id"
                class="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <PlatformIcon :platform="rel.platform" class="size-4 shrink-0 text-primary" />
                    <span class="truncate font-mono text-xs font-medium text-highlighted">
                      {{ rel.fileName }}
                    </span>
                  </div>
                  <div class="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                    <span>{{ rel.fileSizeLabel }}</span>
                    <span>·</span>
                    <span>{{ rel.arch }}</span>
                    <span v-if="rel.edition && rel.edition !== 'Standard'">· {{ rel.edition }}</span>
                  </div>
                </div>

                <div class="flex items-center gap-1.5 shrink-0">
                  <UButton
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-qr-code"
                    @click="qrRelease = rel"
                  />
                  <UButton
                    :to="buildDownloadUrl(rel)"
                    external
                    color="neutral"
                    variant="solid"
                    size="xs"
                    icon="i-lucide-download"
                  >
                    Download
                  </UButton>
                </div>
              </div>
            </div>

            <ChecksumVerifier
              v-for="rel in latestGroup.releases.filter((r) => r.sha256)"
              :key="`chk-${rel.id}`"
              :expected-sha256="rel.sha256"
              :file-name="rel.fileName"
            />
          </div>
        </section>

        <!-- Older / Previous / Pre-release / Deprecated Accordion -->
        <section v-if="olderGroups.length > 0" class="space-y-2.5">
          <div class="flex items-center justify-between">
            <h2 class="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
              Release History ({{ olderGroups.length }})
            </h2>
            <div class="flex items-center gap-1">
              <UButton size="xs" color="neutral" variant="ghost" @click="expandAllOlder">
                Expand all
              </UButton>
              <UButton size="xs" color="neutral" variant="ghost" @click="collapseAllOlder">
                Collapse
              </UButton>
            </div>
          </div>

          <UAccordion
            v-model="openAccordionValues"
            type="multiple"
            :items="olderAccordionItems"
            :ui="{
              root: 'space-y-2',
              item: 'rounded-xl border border-default bg-elevated px-4 overflow-hidden',
              trigger: 'py-3 text-left',
              content: 'pb-4',
            }"
          >
            <template #default="{ item }">
              <div class="flex flex-1 items-center justify-between gap-2 pr-2 min-w-0">
                <div class="flex flex-wrap items-center gap-2 min-w-0">
                  <span class="font-mono text-xs font-semibold text-highlighted">
                    v{{ item.group.version }}
                  </span>
                  <UBadge
                    v-if="item.group.isDeprecated"
                    color="error"
                    variant="soft"
                    size="xs"
                    icon="i-lucide-lock"
                  >
                    Deprecated
                  </UBadge>
                  <UBadge
                    v-else-if="item.group.isPrerelease"
                    color="warning"
                    variant="soft"
                    size="xs"
                  >
                    Pre-release
                  </UBadge>
                  <UBadge v-else color="neutral" variant="soft" size="xs">
                    Stable
                  </UBadge>
                </div>
                <span class="shrink-0 font-mono text-[11px] text-muted">
                  {{ formatDate(item.group.createdAt) }}
                </span>
              </div>
            </template>

            <template #content="{ item }">
              <div class="space-y-3 border-t border-default pt-3">
                <UAlert
                  v-if="item.group.isDeprecated"
                  color="error"
                  variant="soft"
                  icon="i-lucide-shield-ban"
                  title="Deprecated build — downloads blocked"
                  description="This version is marked deprecated by the maintainer and cannot be downloaded."
                />

                <MarkdownViewer
                  v-if="item.group.changelog"
                  :content="item.group.changelog"
                />

                <div class="divide-y divide-default rounded-lg border border-default bg-default/40">
                  <div
                    v-for="rel in item.group.releases"
                    :key="rel.id"
                    class="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <PlatformIcon :platform="rel.platform" class="size-3.5 shrink-0 text-muted" />
                        <span
                          class="truncate font-mono text-xs"
                          :class="rel.isDeprecated ? 'line-through text-muted' : 'text-highlighted'"
                        >
                          {{ rel.fileName }}
                        </span>
                      </div>
                      <div class="mt-0.5 font-mono text-[11px] text-muted">
                        {{ rel.fileSizeLabel }} · {{ rel.arch }}
                      </div>
                    </div>

                    <div v-if="rel.isDeprecated" class="shrink-0">
                      <UBadge color="error" variant="outline" size="xs" icon="i-lucide-lock">
                        Blocked
                      </UBadge>
                    </div>
                    <div v-else class="flex items-center gap-1.5 shrink-0">
                      <UButton
                        color="neutral"
                        variant="ghost"
                        size="xs"
                        icon="i-lucide-qr-code"
                        @click="qrRelease = rel"
                      />
                      <UButton
                        :to="buildDownloadUrl(rel)"
                        external
                        color="neutral"
                        variant="soft"
                        size="xs"
                        icon="i-lucide-download"
                      >
                        Download
                      </UButton>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </UAccordion>
        </section>

        <div
          v-if="!latestGroup && olderGroups.length === 0"
          class="rounded-xl border border-dashed border-default p-10 text-center text-xs text-muted"
        >
          No releases match your current filters.
        </div>
      </div>
    </div>

    <!-- ====================================================================
         LAYOUT B: EXPRESSIVE AURORA — Ambient Hero Banner + Soft Cards
         ==================================================================== -->
    <div v-else-if="isExpressive" class="space-y-6">
      <!-- Ambient Icon-Tinted Hero Banner -->
      <section class="relative overflow-hidden rounded-3xl border border-default bg-elevated p-5 sm:p-7">
        <div
          class="pointer-events-none absolute inset-x-0 top-0 h-36 opacity-25 dark:opacity-35"
          :style="{
            background: `radial-gradient(90% 120% at 15% 0%, ${app.accentColor || '#8b5cf6'}, transparent 75%)`,
          }"
        />

        <div class="relative space-y-5">
          <div class="flex items-center gap-4">
            <AppIconBadge
              :name="app.name"
              :icon-url="app.iconUrl"
              :icon-svg="app.iconSvg"
              :accent-color="app.accentColor"
              size="xl"
            />
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
                  {{ app.name }}
                </h1>
                <UBadge
                  v-if="app.githubSync?.enabled"
                  color="primary"
                  variant="soft"
                  size="xs"
                  icon="i-lucide-badge-check"
                >
                  Verified Sync
                </UBadge>
              </div>
              <p class="mt-1 text-sm text-muted">
                {{ app.tagline || app.category || "Official SSE App" }}
              </p>
              <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span class="inline-flex items-center gap-1 rounded-full bg-muted/80 px-2.5 py-0.5 font-medium">
                  <UIcon name="i-lucide-download" class="size-3" />
                  {{ app.totalDownloads }} downloads
                </span>
                <span class="inline-flex items-center gap-1 rounded-full bg-muted/80 px-2.5 py-0.5 font-medium">
                  <UIcon name="i-lucide-layers" class="size-3" />
                  {{ allVersionGroups.length }} versions
                </span>
                <a
                  v-if="app.repoUrl"
                  :href="app.repoUrl"
                  target="_blank"
                  class="inline-flex items-center gap-1 rounded-full bg-muted/80 px-2.5 py-0.5 font-medium hover:text-highlighted"
                >
                  <UIcon name="i-lucide-github" class="size-3" />
                  GitHub
                </a>
              </div>
            </div>
          </div>

          <!-- Single-Row Thumb-Friendly Download + QR + Share -->
          <div class="flex items-center gap-2">
            <a
              v-if="primaryDownload"
              :href="buildDownloadUrl(primaryDownload)"
              class="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-violet-600/25 transition-transform active:scale-[0.99] hover:bg-violet-500 sm:flex-none"
            >
              <UIcon name="i-lucide-download" class="size-4.5" />
              <span class="truncate">
                Download Latest · v{{ primaryDownload.version }}
              </span>
            </a>
            <div
              v-else
              class="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-muted px-5 py-3 text-sm font-semibold text-muted sm:flex-none"
            >
              <UIcon name="i-lucide-ban" class="size-4" />
              Unavailable
            </div>

            <button
              v-if="primaryDownload"
              type="button"
              aria-label="Show QR Code"
              class="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-default bg-default/70 text-highlighted hover:bg-muted transition-colors"
              @click="qrRelease = primaryDownload"
            >
              <UIcon name="i-lucide-qr-code" class="size-5" />
            </button>
            <button
              type="button"
              aria-label="Share App"
              class="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-default bg-default/70 text-highlighted hover:bg-muted transition-colors"
              @click="handleShare"
            >
              <UIcon name="i-lucide-share-2" class="size-5" />
            </button>
          </div>
        </div>
      </section>

      <!-- Pill Channel Tabs + Search -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            v-for="tab in channelTabs"
            :key="tab.id"
            type="button"
            class="shrink-0 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
            :class="
              channelFilter === tab.id
                ? 'bg-violet-600 text-white shadow-sm dark:bg-violet-500'
                : 'bg-elevated text-muted ring-1 ring-default hover:text-highlighted'
            "
            @click="channelFilter = tab.id"
          >
            <span>{{ tab.label }}</span>
            <span class="opacity-75">{{ tab.count }}</span>
          </button>
        </div>

        <UInput
          v-model="releaseSearch"
          icon="i-lucide-search"
          placeholder="Search versions or files..."
          size="md"
          class="w-full sm:w-64"
          :ui="{ base: 'rounded-full' }"
        />
      </div>

      <!-- Expressive Highlighted Latest Release Card -->
      <section
        v-if="latestGroup"
        class="rounded-3xl border border-violet-500/30 bg-violet-500/[0.04] p-5 dark:bg-violet-500/[0.08]"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="inline-flex size-6 items-center justify-center rounded-full bg-violet-600 text-white">
              <UIcon name="i-lucide-check" class="size-3.5" />
            </span>
            <h2 class="text-base font-bold text-highlighted">
              Latest Release · v{{ latestGroup.version }}
            </h2>
          </div>
          <span class="text-xs text-muted">{{ formatDate(latestGroup.createdAt) }}</span>
        </div>

        <div class="mt-4 space-y-4">
          <MarkdownViewer
            v-if="latestGroup.changelog"
            :content="latestGroup.changelog"
          />

          <div class="grid gap-2.5 sm:grid-cols-2">
            <div
              v-for="rel in latestGroup.releases"
              :key="rel.id"
              class="flex items-center justify-between gap-3 rounded-2xl border border-default bg-elevated p-3.5"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <PlatformIcon :platform="rel.platform" class="size-4 shrink-0 text-violet-500" />
                  <span class="truncate text-xs font-semibold text-highlighted">
                    {{ rel.fileName }}
                  </span>
                </div>
                <div class="mt-0.5 text-[11px] text-muted">
                  {{ rel.fileSizeLabel }} · {{ rel.arch }}
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  icon="i-lucide-qr-code"
                  @click="qrRelease = rel"
                />
                <UButton
                  :to="buildDownloadUrl(rel)"
                  external
                  color="primary"
                  size="xs"
                  icon="i-lucide-download"
                  class="rounded-full"
                >
                  Get
                </UButton>
              </div>
            </div>
          </div>

          <ChecksumVerifier
            v-for="rel in latestGroup.releases.filter((r) => r.sha256)"
            :key="`exp-chk-${rel.id}`"
            :expected-sha256="rel.sha256"
            :file-name="rel.fileName"
          />
        </div>
      </section>

      <!-- Previous Versions Accordion -->
      <section v-if="olderGroups.length > 0" class="space-y-3">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-bold text-highlighted">
            Previous Versions ({{ olderGroups.length }})
          </h2>
          <div class="flex items-center gap-1">
            <UButton size="xs" color="neutral" variant="ghost" @click="expandAllOlder">
              Expand all
            </UButton>
            <UButton size="xs" color="neutral" variant="ghost" @click="collapseAllOlder">
              Collapse
            </UButton>
          </div>
        </div>

        <UAccordion
          v-model="openAccordionValues"
          type="multiple"
          :items="olderAccordionItems"
          :ui="{
            root: 'space-y-2.5',
            item: 'rounded-2xl border border-default bg-elevated px-4 overflow-hidden',
            trigger: 'py-3.5 text-left',
            content: 'pb-4',
          }"
        >
          <template #default="{ item }">
            <div class="flex flex-1 items-center justify-between gap-2 pr-2 min-w-0">
              <div class="flex items-center gap-2 min-w-0">
                <span class="font-semibold text-sm text-highlighted">
                  v{{ item.group.version }}
                </span>
                <UBadge
                  v-if="item.group.isDeprecated"
                  color="error"
                  variant="soft"
                  size="xs"
                  icon="i-lucide-lock"
                >
                  Deprecated
                </UBadge>
                <UBadge
                  v-else-if="item.group.isPrerelease"
                  color="warning"
                  variant="soft"
                  size="xs"
                >
                  Pre-release
                </UBadge>
                <UBadge v-else color="neutral" variant="soft" size="xs">
                  Stable
                </UBadge>
              </div>
              <span class="shrink-0 text-xs text-muted">
                {{ formatDate(item.group.createdAt) }}
              </span>
            </div>
          </template>

          <template #content="{ item }">
            <div class="space-y-3 border-t border-default pt-3">
              <UAlert
                v-if="item.group.isDeprecated"
                color="error"
                variant="soft"
                icon="i-lucide-lock"
                title="Deprecated version — download disabled"
              />
              <MarkdownViewer
                v-if="item.group.changelog"
                :content="item.group.changelog"
              />
              <div class="space-y-2">
                <div
                  v-for="rel in item.group.releases"
                  :key="rel.id"
                  class="flex items-center justify-between gap-2 rounded-xl bg-muted/60 p-3"
                >
                  <div class="min-w-0">
                    <div
                      class="truncate text-xs font-medium"
                      :class="rel.isDeprecated ? 'line-through text-muted' : 'text-highlighted'"
                    >
                      {{ rel.fileName }}
                    </div>
                    <div class="text-[11px] text-muted">
                      {{ rel.fileSizeLabel }} · {{ rel.arch }}
                    </div>
                  </div>
                  <UBadge
                    v-if="rel.isDeprecated"
                    color="error"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-lock"
                  >
                    Blocked
                  </UBadge>
                  <UButton
                    v-else
                    :to="buildDownloadUrl(rel)"
                    external
                    color="neutral"
                    variant="soft"
                    size="xs"
                    icon="i-lucide-download"
                    class="rounded-full"
                  >
                    Download
                  </UButton>
                </div>
              </div>
            </div>
          </template>
        </UAccordion>
      </section>
    </div>

    <!-- ====================================================================
         LAYOUT C: NATIVE BENTO (DEFAULT) — Clean Airy App Store + 4-Col Stats Strip
         ==================================================================== -->
    <div v-else class="space-y-6">
      <!-- Clean Open App Header (Zero Double-Nested Boxes!) -->
      <section class="space-y-5">
        <div class="flex items-center gap-4">
          <AppIconBadge
            :name="app.name"
            :icon-url="app.iconUrl"
            :icon-svg="app.iconSvg"
            :accent-color="app.accentColor"
            size="xl"
          />
          <div class="min-w-0 flex-1">
            <h1 class="truncate text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
              {{ app.name }}
            </h1>
            <p class="mt-0.5 text-sm text-muted">
              {{ app.category || "SSE App" }}
              <span v-if="app.githubSync?.enabled" class="text-emerald-600 dark:text-emerald-400">
                · GitHub Verified
              </span>
            </p>
            <p
              v-if="app.tagline"
              class="mt-1 hidden text-xs text-muted sm:block"
            >
              {{ app.tagline }}
            </p>
          </div>
        </div>

        <!-- Primary Action Row: Full-width Emerald CTA + Inline QR & Share Icons -->
        <div class="flex items-center gap-2">
          <a
            v-if="primaryDownload"
            :href="buildDownloadUrl(primaryDownload)"
            class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-500/20 transition-colors hover:bg-emerald-600 sm:flex-none"
          >
            <UIcon name="i-lucide-download" class="size-4.5" />
            <span class="truncate">
              Download v{{ primaryDownload.version }} ({{ formatExtLabel(primaryDownload.fileFormat) }})
            </span>
          </a>
          <div
            v-else
            class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-muted px-5 py-3 text-sm font-medium text-muted sm:flex-none"
          >
            <UIcon name="i-lucide-ban" class="size-4" />
            No Active Build
          </div>

          <button
            v-if="primaryDownload"
            type="button"
            aria-label="QR Code"
            class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-elevated text-highlighted ring-1 ring-default transition-colors hover:bg-muted"
            @click="qrRelease = primaryDownload"
          >
            <UIcon name="i-lucide-qr-code" class="size-5" />
          </button>
          <button
            type="button"
            aria-label="Share"
            class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-elevated text-highlighted ring-1 ring-default transition-colors hover:bg-muted"
            @click="handleShare"
          >
            <UIcon name="i-lucide-share-2" class="size-5" />
          </button>
        </div>

        <!-- Clean 4-Column Horizontal Stats Strip (Never wraps awkwardly on mobile!) -->
        <div class="grid grid-cols-4 divide-x divide-default rounded-2xl bg-elevated py-3 text-center ring-1 ring-default">
          <div class="px-2">
            <div class="text-sm font-bold text-highlighted">{{ app.totalDownloads }}</div>
            <div class="mt-0.5 text-[11px] text-muted">Downloads</div>
          </div>
          <div class="px-2">
            <div class="flex items-center justify-center gap-1 text-sm font-bold text-highlighted">
              <PlatformIcon
                v-if="availablePlatforms[0]"
                :platform="availablePlatforms[0]"
                class="size-4 text-emerald-500"
              />
              <span class="hidden sm:inline">
                {{ availablePlatforms[0] ? PLATFORM_MAP[availablePlatforms[0]]?.shortLabel : "Multi" }}
              </span>
            </div>
            <div class="mt-0.5 text-[11px] text-muted">
              {{ availablePlatforms.length > 1 ? `${availablePlatforms.length} OS` : (availablePlatforms[0] ? PLATFORM_MAP[availablePlatforms[0]]?.shortLabel : "OS") }}
            </div>
          </div>
          <div class="px-2">
            <div class="text-sm font-bold text-highlighted">{{ allVersionGroups.length }}</div>
            <div class="mt-0.5 text-[11px] text-muted">Releases</div>
          </div>
          <a
            v-if="app.repoUrl"
            :href="app.repoUrl"
            target="_blank"
            class="px-2 group"
          >
            <div class="flex items-center justify-center text-highlighted group-hover:text-primary transition-colors">
              <UIcon name="i-lucide-github" class="size-4.5" />
            </div>
            <div class="mt-0.5 text-[11px] text-muted group-hover:text-primary transition-colors">GitHub</div>
          </a>
          <div v-else class="px-2">
            <div class="flex items-center justify-center text-emerald-500">
              <UIcon name="i-lucide-shield-check" class="size-4.5" />
            </div>
            <div class="mt-0.5 text-[11px] text-muted">Verified</div>
          </div>
        </div>
      </section>

      <!-- Segmented Channel Pills + Search -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div class="inline-flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl bg-muted/70 p-1 ring-1 ring-inset ring-default">
          <button
            v-for="tab in channelTabs"
            :key="tab.id"
            type="button"
            class="shrink-0 flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all"
            :class="
              channelFilter === tab.id
                ? 'bg-elevated text-highlighted shadow-xs'
                : 'text-muted hover:text-highlighted'
            "
            @click="channelFilter = tab.id"
          >
            <span>{{ tab.label }}</span>
            <span class="text-[10px] opacity-65">{{ tab.count }}</span>
          </button>
        </div>

        <UInput
          v-model="releaseSearch"
          icon="i-lucide-search"
          placeholder="Search versions or files..."
          size="md"
          class="w-full sm:w-64"
        />
      </div>

      <!-- Elevated Latest Release Card -->
      <section
        v-if="latestGroup"
        class="rounded-2xl bg-elevated p-5 ring-1 ring-default"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="font-mono text-base font-bold text-highlighted">
              v{{ latestGroup.version }}
            </span>
            <UBadge color="success" variant="soft" size="xs">Latest</UBadge>
          </div>
          <span class="text-xs text-muted">{{ formatDate(latestGroup.createdAt) }}</span>
        </div>

        <div class="mt-4 space-y-4">
          <MarkdownViewer
            v-if="latestGroup.changelog"
            :content="latestGroup.changelog"
          />

          <div class="space-y-2">
            <div
              v-for="rel in latestGroup.releases"
              :key="rel.id"
              class="flex flex-col gap-2.5 rounded-xl bg-muted/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <PlatformIcon :platform="rel.platform" class="size-4 shrink-0 text-emerald-500" />
                  <span class="truncate font-mono text-xs font-semibold text-highlighted">
                    {{ rel.fileName }}
                  </span>
                </div>
                <div class="mt-0.5 text-[11px] text-muted">
                  {{ rel.fileSizeLabel }} · {{ rel.arch }}
                  <span v-if="rel.edition && rel.edition !== 'Standard'"> · {{ rel.edition }}</span>
                </div>
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  icon="i-lucide-qr-code"
                  @click="qrRelease = rel"
                />
                <UButton
                  :to="buildDownloadUrl(rel)"
                  external
                  color="primary"
                  size="xs"
                  icon="i-lucide-download"
                >
                  Download
                </UButton>
              </div>
            </div>
          </div>

          <ChecksumVerifier
            v-for="rel in latestGroup.releases.filter((r) => r.sha256)"
            :key="`bento-chk-${rel.id}`"
            :expected-sha256="rel.sha256"
            :file-name="rel.fileName"
          />
        </div>
      </section>

      <!-- Minimal Flat Accordion Rows for Older / Pre-release / Deprecated Versions -->
      <section v-if="olderGroups.length > 0" class="space-y-2.5">
        <div class="flex items-center justify-between">
          <h2 class="text-xs font-semibold uppercase tracking-wider text-muted">
            Older &amp; Other Releases ({{ olderGroups.length }})
          </h2>
          <div class="flex items-center gap-1">
            <UButton size="xs" color="neutral" variant="ghost" @click="expandAllOlder">
              Expand all
            </UButton>
            <UButton size="xs" color="neutral" variant="ghost" @click="collapseAllOlder">
              Collapse
            </UButton>
          </div>
        </div>

        <UAccordion
          v-model="openAccordionValues"
          type="multiple"
          :items="olderAccordionItems"
          :ui="{
            root: 'space-y-2',
            item: 'rounded-2xl bg-elevated px-4 ring-1 ring-default overflow-hidden',
            trigger: 'py-3.5 text-left',
            content: 'pb-4',
          }"
        >
          <template #default="{ item }">
            <div class="flex flex-1 items-center justify-between gap-2 pr-2 min-w-0">
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <span class="font-mono text-sm font-semibold text-highlighted">
                  v{{ item.group.version }}
                </span>
                <UBadge
                  v-if="item.group.isDeprecated"
                  color="error"
                  variant="soft"
                  size="xs"
                  icon="i-lucide-ban"
                >
                  Deprecated
                </UBadge>
                <UBadge
                  v-else-if="item.group.isPrerelease"
                  color="warning"
                  variant="soft"
                  size="xs"
                >
                  Pre-release
                </UBadge>
                <UBadge v-else color="neutral" variant="soft" size="xs">
                  Stable
                </UBadge>
              </div>
              <span class="shrink-0 text-xs text-muted">
                {{ formatDate(item.group.createdAt) }}
              </span>
            </div>
          </template>

          <template #content="{ item }">
            <div class="space-y-3 border-t border-default pt-3">
              <UAlert
                v-if="item.group.isDeprecated"
                color="error"
                variant="soft"
                icon="i-lucide-shield-ban"
                title="Deprecated version — downloads disabled"
                description="This build has been deprecated and cannot be downloaded."
              />

              <MarkdownViewer
                v-if="item.group.changelog"
                :content="item.group.changelog"
              />

              <div class="space-y-2">
                <div
                  v-for="rel in item.group.releases"
                  :key="rel.id"
                  class="flex flex-col gap-2 rounded-xl bg-muted/60 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div class="min-w-0">
                    <div class="flex items-center gap-2">
                      <PlatformIcon :platform="rel.platform" class="size-3.5 shrink-0 text-muted" />
                      <span
                        class="truncate font-mono text-xs"
                        :class="rel.isDeprecated ? 'line-through text-muted' : 'text-highlighted'"
                      >
                        {{ rel.fileName }}
                      </span>
                    </div>
                    <div class="mt-0.5 text-[11px] text-muted">
                      {{ rel.fileSizeLabel }} · {{ rel.arch }}
                    </div>
                  </div>

                  <UBadge
                    v-if="rel.isDeprecated"
                    color="error"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-lock"
                  >
                    Blocked
                  </UBadge>
                  <div v-else class="flex items-center gap-1.5 shrink-0">
                    <UButton
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      icon="i-lucide-qr-code"
                      @click="qrRelease = rel"
                    />
                    <UButton
                      :to="buildDownloadUrl(rel)"
                      external
                      color="neutral"
                      variant="soft"
                      size="xs"
                      icon="i-lucide-download"
                    >
                      Download
                    </UButton>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </UAccordion>
      </section>

      <div
        v-if="!latestGroup && olderGroups.length === 0"
        class="rounded-2xl border border-dashed border-default p-10 text-center text-xs text-muted"
      >
        No releases match your current filters.
      </div>
    </div>

    <!-- QR Download Modal -->
    <QrDownloadModal
      v-if="qrRelease && app"
      v-model:open="qrOpen"
      :app-name="app.name"
      :version="qrRelease.version"
      :file-name="qrRelease.fileName"
      :download-path="buildDownloadUrl(qrRelease)"
    />

    <!-- Admin Manage Deprecated Versions Modal (Wildcard Combobox + Checkboxes) -->
    <UModal
      v-model:open="deprecateModalOpen"
      title="Manage Deprecated Versions"
      description="Block exact versions or wildcard ranges (e.g. v1.x, v1.1.x). Matched builds are blocked in UI and at /api/download."
      :ui="{ content: 'sm:max-w-xl' }"
    >
      <template #body>
        <DeprecationRulePicker
          v-model="draftDeprecatedRules"
          :versions="allKnownVersions"
        />
      </template>

      <template #footer>
        <div class="flex w-full items-center justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="deprecateModalOpen = false"
          >
            Cancel
          </UButton>
          <UButton
            color="error"
            icon="i-lucide-shield-ban"
            :loading="savingDeprecated"
            @click="saveDeprecatedRules"
          >
            Save Deprecation Rules
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
