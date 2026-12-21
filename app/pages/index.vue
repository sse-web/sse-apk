<script setup lang="ts">
import type { ApkAppDTO, PlatformId } from "../../shared/types/apk";
import {
  ALL_FILE_FORMATS,
  PLATFORMS,
  PLATFORM_MAP,
} from "../../shared/utils/platforms";

const { detectedOs, osReady, user } = useApkAuth();

const apps = ref<ApkAppDTO[]>([]);
const loading = ref(true);
const searchQuery = ref("");
const selectedPlatforms = ref<PlatformId[]>([]);
const matchMode = ref<"any" | "all">("any");
const selectedCategory = ref("all");
const selectedFormat = ref("all");
const sortBy = ref<"featured" | "downloads" | "updated" | "name">("featured");

const totalApps = ref(0);
const totalBuilds = ref(0);
const totalDownloads = ref(0);
const categories = ref<string[]>([]);

async function fetchApps() {
  loading.value = true;
  try {
    const data = await $fetch<{
      apps: ApkAppDTO[];
      totalApps: number;
      totalBuilds: number;
      totalDownloads: number;
      categories: string[];
    }>("/api/apps");
    apps.value = data.apps || [];
    totalApps.value = data.totalApps || 0;
    totalBuilds.value = data.totalBuilds || 0;
    totalDownloads.value = data.totalDownloads || 0;
    categories.value = data.categories || [];
  } catch {
    apps.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void fetchApps();
});

function togglePlatform(plat: PlatformId) {
  if (selectedPlatforms.value.includes(plat)) {
    selectedPlatforms.value = selectedPlatforms.value.filter((p) => p !== plat);
  } else {
    selectedPlatforms.value = [...selectedPlatforms.value, plat];
  }
}

function resetFilters() {
  searchQuery.value = "";
  selectedPlatforms.value = [];
  selectedCategory.value = "all";
  selectedFormat.value = "all";
  sortBy.value = "featured";
}

const categoryItems = computed(() => [
  { label: "All Categories", value: "all" },
  ...categories.value.map((c) => ({ label: c, value: c })),
]);

const formatItems = computed(() => [
  { label: "All Formats", value: "all" },
  ...ALL_FILE_FORMATS.filter((f) => f.value !== "other").map((f) => ({
    label: f.label,
    value: f.value,
  })),
]);

const sortItems = [
  { label: "Featured First", value: "featured" },
  { label: "Most Downloaded", value: "downloads" },
  { label: "Recently Updated", value: "updated" },
  { label: "Name (A–Z)", value: "name" },
];

const filteredApps = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const list = apps.value.filter((app) => {
    if (selectedPlatforms.value.length > 0) {
      const has =
        matchMode.value === "all"
          ? selectedPlatforms.value.every((p) =>
              app.availablePlatforms.includes(p)
            )
          : selectedPlatforms.value.some((p) =>
              app.availablePlatforms.includes(p)
            );
      if (!has) return false;
    }
    if (selectedCategory.value !== "all") {
      if (app.category.toLowerCase() !== selectedCategory.value.toLowerCase()) {
        return false;
      }
    }
    if (selectedFormat.value !== "all") {
      if (!app.releases.some((r) => r.fileFormat === selectedFormat.value)) {
        return false;
      }
    }
    if (q) {
      const hay = [
        app.name,
        app.slug,
        app.tagline,
        app.description,
        app.category,
        ...app.availablePlatforms,
        ...app.releases.map((r) => `${r.fileFormat} ${r.fileName} ${r.version}`),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...list].sort((a, b) => {
    if (sortBy.value === "downloads") {
      return (b.totalDownloads || 0) - (a.totalDownloads || 0);
    }
    if (sortBy.value === "updated") {
      return (b.updatedAt || "").localeCompare(a.updatedAt || "");
    }
    if (sortBy.value === "name") {
      return a.name.localeCompare(b.name);
    }
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return (a.sortOrder ?? 100) - (b.sortOrder ?? 100);
  });
});

const hasActiveFilters = computed(
  () =>
    Boolean(searchQuery.value.trim()) ||
    selectedPlatforms.value.length > 0 ||
    selectedCategory.value !== "all" ||
    selectedFormat.value !== "all"
);
</script>

<template>
  <div class="space-y-6">
    <!-- Hero Banner -->
    <UCard
      class="relative overflow-hidden border-primary/25 bg-gradient-to-br from-primary/10 via-elevated to-elevated"
      :ui="{ body: 'p-6 sm:p-8' }"
    >
      <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div class="max-w-2xl space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              color="primary"
              variant="subtle"
              icon="i-lucide-shield-check"
              label="Verified SSE Distribution"
            />
            <UBadge
              v-if="osReady"
              color="neutral"
              variant="outline"
              :label="`Detected: ${PLATFORM_MAP[detectedOs].label}`"
            />
          </div>

          <h1 class="text-2xl font-black tracking-tight text-highlighted sm:text-4xl">
            Official Apps for Every Device
          </h1>
          <p class="text-sm leading-relaxed text-muted sm:text-base">
            Download signed Android APKs, Windows installers, macOS DMGs, Linux
            packages, and iOS builds directly from SSE World with live GitHub
            Releases sync and SHA-256 verification.
          </p>

          <div class="flex flex-wrap items-center gap-2 pt-1">
            <UButton
              v-if="osReady && !selectedPlatforms.includes(detectedOs)"
              color="primary"
              variant="solid"
              icon="i-lucide-sparkles"
              :label="`Filter for ${PLATFORM_MAP[detectedOs].shortLabel}`"
              @click="togglePlatform(detectedOs)"
            />
            <UButton
              v-if="user?.isAdmin"
              to="/app/add"
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              label="Publish App"
            />
            <UButton
              to="/downloads"
              color="neutral"
              variant="ghost"
              icon="i-lucide-history"
              label="My Downloads"
            />
          </div>
        </div>

        <!-- Stats -->
        <div class="grid grid-cols-3 gap-3 sm:min-w-[300px]">
          <div class="rounded-2xl border border-default bg-elevated/90 p-3.5 text-center">
            <div class="text-xl font-black text-highlighted sm:text-2xl">
              {{ totalApps }}
            </div>
            <div class="mt-0.5 text-[11px] font-semibold text-muted">Apps</div>
          </div>
          <div class="rounded-2xl border border-default bg-elevated/90 p-3.5 text-center">
            <div class="text-xl font-black text-primary sm:text-2xl">
              {{ totalBuilds }}
            </div>
            <div class="mt-0.5 text-[11px] font-semibold text-muted">Builds</div>
          </div>
          <div class="rounded-2xl border border-default bg-elevated/90 p-3.5 text-center">
            <div class="text-xl font-black text-highlighted sm:text-2xl">
              {{ totalDownloads.toLocaleString() }}
            </div>
            <div class="mt-0.5 text-[11px] font-semibold text-muted">Downloads</div>
          </div>
        </div>
      </div>
    </UCard>

    <!-- Search & Filter Bar -->
    <UCard :ui="{ body: 'space-y-4 p-4 sm:p-5' }">
      <div class="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div class="md:col-span-5">
          <UInput
            v-model="searchQuery"
            icon="i-lucide-search"
            placeholder="Search apps, versions, or file formats (.apk, .exe, .dmg)..."
            size="md"
          />
        </div>
        <div class="md:col-span-2">
          <USelect
            v-model="selectedCategory"
            :items="categoryItems"
            value-key="value"
            size="md"
          />
        </div>
        <div class="md:col-span-2">
          <USelect
            v-model="selectedFormat"
            :items="formatItems"
            value-key="value"
            size="md"
          />
        </div>
        <div class="md:col-span-3">
          <USelect
            v-model="sortBy"
            :items="sortItems"
            value-key="value"
            icon="i-lucide-arrow-up-down"
            size="md"
          />
        </div>
      </div>

      <!-- OS Filter Pills -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-muted pt-3.5">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="mr-1 text-[11px] font-bold uppercase tracking-wider text-muted">
            Platform:
          </span>
          <UButton
            v-for="p in PLATFORMS"
            :key="p.id"
            size="xs"
            :color="selectedPlatforms.includes(p.id) ? 'primary' : 'neutral'"
            :variant="selectedPlatforms.includes(p.id) ? 'soft' : 'outline'"
            @click="togglePlatform(p.id)"
          >
            <PlatformIcon :platform="p.id" class="size-3.5" />
            <span>{{ p.shortLabel }}</span>
          </UButton>
        </div>

        <div class="flex items-center gap-2">
          <UButton
            v-if="selectedPlatforms.length > 1"
            size="xs"
            color="neutral"
            variant="ghost"
            :label="matchMode === 'any' ? 'Match: Any OS' : 'Match: All OS'"
            @click="matchMode = matchMode === 'any' ? 'all' : 'any'"
          />
          <UButton
            v-if="hasActiveFilters"
            size="xs"
            color="error"
            variant="ghost"
            icon="i-lucide-x"
            label="Reset"
            @click="resetFilters"
          />
        </div>
      </div>
    </UCard>

    <!-- App Grid -->
    <div v-if="loading" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="n in 6" :key="n" class="h-56 rounded-2xl" />
    </div>

    <UCard
      v-else-if="filteredApps.length === 0"
      class="py-12 text-center"
    >
      <div class="mx-auto flex max-w-sm flex-col items-center gap-3">
        <UIcon name="i-lucide-search-x" class="size-10 text-muted" />
        <div class="text-base font-extrabold text-highlighted">
          No matching apps found
        </div>
        <p class="text-xs text-muted">
          Try clearing your platform, category, or search filters to view all
          available SSE apps.
        </p>
        <UButton
          color="primary"
          variant="soft"
          label="Reset All Filters"
          @click="resetFilters"
        />
      </div>
    </UCard>

    <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <AppCard
        v-for="app in filteredApps"
        :key="app.slug"
        :app="app"
        :preferred-platform="selectedPlatforms[0] || null"
      />
    </div>
  </div>
</template>
