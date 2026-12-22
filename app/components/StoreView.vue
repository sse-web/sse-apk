<script setup lang="ts">
import type { ApkAppDTO, PlatformId } from "../../shared/types/apk";
import { PLATFORMS, PLATFORM_MAP } from "../../shared/utils/platforms";

const { user, detectedOs, osReady } = useApkAuth();
const { uiTheme, themes, isBento, isLinear, isExpressive, setUiTheme } = useUiTheme();

const search = ref("");
const activePlatform = ref<PlatformId | "all">("all");
const activeCategory = ref<string>("all");

const { data, pending, error, refresh } = await useFetch<{ apps: ApkAppDTO[] }>(
  "/api/apps",
  {
    key: "store-apps-list",
    default: () => ({ apps: [] }),
  }
);

const apps = computed(() => data.value?.apps || []);

const categories = computed(() => {
  const set = new Set<string>();
  for (const a of apps.value) {
    if (a.category) set.add(a.category);
  }
  return Array.from(set).sort();
});

const filteredApps = computed(() => {
  const q = search.value.trim().toLowerCase();
  return apps.value.filter((app) => {
    if (activeCategory.value !== "all" && app.category !== activeCategory.value) {
      return false;
    }
    if (activePlatform.value !== "all") {
      const hasPlat = app.releases.some(
        (r) => r.platform === activePlatform.value && !r.isDeprecated
      );
      if (!hasPlat) return false;
    }
    if (q) {
      const hay = `${app.name} ${app.slug} ${app.tagline} ${app.description} ${app.category} ${(app.tags || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

const totalDownloads = computed(() =>
  apps.value.reduce((acc, a) => acc + (a.totalDownloads || 0), 0)
);

const totalReleases = computed(() =>
  apps.value.reduce((acc, a) => acc + a.releases.length, 0)
);

const recommendedApps = computed(() => {
  const recs = apps.value.filter((a) => a.recommended || a.featured);
  return recs.length > 0 ? recs.slice(0, 6) : apps.value.slice(0, 4);
});
</script>

<template>
  <div class="space-y-6 min-w-0">
    <!-- ====================================================================
         THEME 2: LINEAR — Minimalist Precision Header & Command Search
         ==================================================================== -->
    <section v-if="isLinear" class="space-y-5">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-default pb-5">
        <div>
          <div class="flex items-center gap-2 text-xs font-mono text-muted">
            <span class="inline-block size-2 rounded-full bg-emerald-500" />
            <span>SSE DISTRIBUTION REGISTRY</span>
            <span>·</span>
            <span>{{ apps.length }} APPS</span>
          </div>
          <h1 class="mt-2 text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
            Verified App Releases
          </h1>
          <p class="mt-1 text-sm text-muted">
            Direct SHA-256 verified installers synced live from GitHub Releases.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <UButton
            v-if="user?.isAdmin"
            to="/app/add"
            color="neutral"
            variant="solid"
            size="sm"
            icon="i-lucide-plus"
          >
            Publish App
          </UButton>
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-refresh-cw"
            :loading="pending"
            @click="refresh()"
          >
            Refresh
          </UButton>
        </div>
      </div>

      <!-- Command Search + Underline OS Filter -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Search apps, tags, or packages..."
          size="md"
          class="w-full sm:max-w-sm"
        />

        <div class="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-default sm:border-b-0">
          <button
            type="button"
            class="shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
            :class="
              activePlatform === 'all'
                ? 'bg-muted text-highlighted'
                : 'text-muted hover:text-highlighted'
            "
            @click="activePlatform = 'all'"
          >
            All OS
          </button>
          <button
            v-for="p in PLATFORMS.filter((x) => x.id !== 'other')"
            :key="p.id"
            type="button"
            class="shrink-0 flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
            :class="
              activePlatform === p.id
                ? 'bg-muted text-highlighted'
                : 'text-muted hover:text-highlighted'
            "
            @click="activePlatform = p.id"
          >
            <PlatformIcon :platform="p.id" class="size-3.5" />
            <span>{{ p.shortLabel }}</span>
          </button>
        </div>
      </div>
    </section>

    <!-- ====================================================================
         THEME 3: EXPRESSIVE — Ambient Aurora Hero & Pill Filters
         ==================================================================== -->
    <section v-else-if="isExpressive" class="space-y-5">
      <div
        class="relative overflow-hidden rounded-3xl border border-default bg-elevated p-6 sm:p-8"
      >
        <div
          class="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-violet-500/20 blur-3xl dark:bg-violet-500/25"
        />
        <div
          class="pointer-events-none absolute -bottom-24 -left-16 size-64 rounded-full bg-emerald-500/15 blur-3xl dark:bg-emerald-500/20"
        />

        <div class="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div class="max-w-xl">
            <div class="inline-flex items-center gap-1.5 rounded-full bg-violet-500/12 px-3 py-1 text-xs font-semibold text-violet-600 dark:text-violet-300">
              <UIcon name="i-lucide-sparkles" class="size-3.5" />
              <span>SSE Ecosystem Store</span>
              <span v-if="osReady" class="opacity-70">· {{ PLATFORM_MAP[detectedOs]?.label }}</span>
            </div>
            <h1 class="mt-3 text-2xl font-extrabold tracking-tight text-highlighted sm:text-4xl">
              Discover & Install SSE Apps
            </h1>
            <p class="mt-2 text-sm text-muted">
              Official builds with SHA-256 verification, live GitHub sync, and instant QR install.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <div class="rounded-2xl bg-muted/70 px-4 py-2.5 text-center">
              <div class="text-lg font-bold text-highlighted leading-none">{{ apps.length }}</div>
              <div class="mt-1 text-[11px] text-muted">Apps</div>
            </div>
            <div class="rounded-2xl bg-muted/70 px-4 py-2.5 text-center">
              <div class="text-lg font-bold text-highlighted leading-none">{{ totalReleases }}</div>
              <div class="mt-1 text-[11px] text-muted">Releases</div>
            </div>
            <div class="rounded-2xl bg-muted/70 px-4 py-2.5 text-center">
              <div class="text-lg font-bold text-highlighted leading-none">{{ totalDownloads }}</div>
              <div class="mt-1 text-[11px] text-muted">Downloads</div>
            </div>
          </div>
        </div>

        <!-- Search + OS Pills -->
        <div class="relative mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Search apps, features, or versions..."
            size="lg"
            class="w-full sm:max-w-md"
            :ui="{ base: 'rounded-full' }"
          />
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              class="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
              :class="
                activePlatform === 'all'
                  ? 'bg-violet-600 text-white shadow-sm dark:bg-violet-500'
                  : 'bg-muted/80 text-muted hover:text-highlighted'
              "
              @click="activePlatform = 'all'"
            >
              All
            </button>
            <button
              v-for="p in PLATFORMS.filter((x) => x.id !== 'other')"
              :key="p.id"
              type="button"
              class="shrink-0 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all"
              :class="
                activePlatform === p.id
                  ? 'bg-violet-600 text-white shadow-sm dark:bg-violet-500'
                  : 'bg-muted/80 text-muted hover:text-highlighted'
              "
              @click="activePlatform = p.id"
            >
              <PlatformIcon :platform="p.id" class="size-3.5" />
              <span>{{ p.shortLabel }}</span>
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- ====================================================================
         THEME 1: BENTO — Clean Native App Store Header
         ==================================================================== -->
    <section v-else class="space-y-4">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
            App Store
          </h1>
          <p class="mt-0.5 text-sm text-muted">
            Verified builds for {{ osReady ? PLATFORM_MAP[detectedOs]?.label : "your device" }} and all platforms.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Search apps..."
            size="md"
            class="flex-1 sm:w-64"
          />
          <UButton
            v-if="user?.isAdmin"
            to="/app/add"
            color="primary"
            size="md"
            icon="i-lucide-plus"
          >
            <span class="hidden sm:inline">Add App</span>
          </UButton>
        </div>
      </div>

      <!-- Segmented OS Filter Rail -->
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            class="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors"
            :class="
              activePlatform === 'all'
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'bg-elevated text-muted ring-1 ring-default hover:text-highlighted'
            "
            @click="activePlatform = 'all'"
          >
            All Platforms
          </button>
          <button
            v-for="p in PLATFORMS.filter((x) => x.id !== 'other')"
            :key="p.id"
            type="button"
            class="shrink-0 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors"
            :class="
              activePlatform === p.id
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'bg-elevated text-muted ring-1 ring-default hover:text-highlighted'
            "
            @click="activePlatform = p.id"
          >
            <PlatformIcon :platform="p.id" class="size-3.5" />
            <span>{{ p.shortLabel }}</span>
          </button>
        </div>

        <div class="hidden md:flex items-center gap-2 text-xs text-muted shrink-0">
          <span>{{ apps.length }} apps</span>
          <span>·</span>
          <span>{{ totalDownloads }} downloads</span>
        </div>
      </div>
    </section>

    <!-- Category Pills (when multiple categories exist) -->
    <div
      v-if="categories.length > 1"
      class="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
    >
      <button
        type="button"
        class="shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors"
        :class="
          activeCategory === 'all'
            ? 'bg-muted text-highlighted font-semibold'
            : 'text-muted hover:text-highlighted'
        "
        @click="activeCategory = 'all'"
      >
        All Categories
      </button>
      <button
        v-for="cat in categories"
        :key="cat"
        type="button"
        class="shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors"
        :class="
          activeCategory === cat
            ? 'bg-muted text-highlighted font-semibold'
            : 'text-muted hover:text-highlighted'
        "
        @click="activeCategory = cat"
      >
        {{ cat }}
      </button>
    </div>

        <!-- Recommended for You Showcase -->
    <section
      v-if="!search.trim() && activeCategory === 'all' && recommendedApps.length > 0"
      class="space-y-3"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-sparkles" class="size-4 text-emerald-500" />
          <h2 class="text-sm font-extrabold tracking-tight text-highlighted uppercase">
            Recommended for You
          </h2>
        </div>
        <span class="text-xs text-muted">Curated SSE Apps</span>
      </div>
      <div class="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">
        <NuxtLink
          v-for="rec in recommendedApps"
          :key="`rec-${rec.slug}`"
          :to="`/app/${rec.slug}`"
          :class="[
            'group flex shrink-0 snap-start items-center gap-3 overflow-hidden rounded-2xl border border-default bg-elevated/80 p-3.5 transition hover:border-primary/50 hover:shadow-sm sm:w-auto',
            recommendedApps.length === 1 ? 'w-full' : 'w-[260px]'
          ]"
        >
          <AppIconBadge
            :name="rec.name"
            :accent="rec.accent"
            :icon="rec.icon"
            :icon-svg="rec.iconSvg"
            size="md"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="truncate text-sm font-bold text-highlighted group-hover:text-primary">
                {{ rec.name }}
              </span>
              <UBadge
                v-if="rec.recommended"
                color="primary"
                variant="subtle"
                size="xs"
              >
                Pick
              </UBadge>
            </div>
            <p class="truncate text-xs text-muted mt-0.5">
              {{ rec.tagline || rec.category }}
            </p>
          </div>
        </NuxtLink>
      </div>
    </section>

<!-- Loading Skeletons -->
    <div
      v-if="pending && apps.length === 0"
      class="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <div
        v-for="i in 6"
        :key="i"
        class="h-44 animate-pulse bg-elevated ring-1 ring-default"
        :class="isExpressive ? 'rounded-3xl' : isLinear ? 'rounded-xl' : 'rounded-2xl'"
      />
    </div>

    <!-- Error State -->
    <UAlert
      v-else-if="error"
      color="error"
      variant="soft"
      icon="i-lucide-alert-circle"
      title="Could not load apps"
      :description="error.message"
    >
      <template #actions>
        <UButton color="error" variant="outline" size="xs" @click="refresh()">
          Retry
        </UButton>
      </template>
    </UAlert>

    <!-- Empty State -->
    <div
      v-else-if="filteredApps.length === 0"
      class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-default bg-elevated/50 px-6 py-16 text-center"
    >
      <UIcon name="i-lucide-package-search" class="size-10 text-muted/60" />
      <h2 class="mt-3 text-base font-semibold text-highlighted">No matching apps</h2>
      <p class="mt-1 text-xs text-muted">
        Try clearing your search or switching the OS filter.
      </p>
      <UButton
        v-if="search || activePlatform !== 'all' || activeCategory !== 'all'"
        class="mt-4"
        color="neutral"
        variant="soft"
        size="sm"
        @click="
          search = '';
          activePlatform = 'all';
          activeCategory = 'all';
        "
      >
        Reset Filters
      </UButton>
    </div>

    <!-- Apps Grid -->
    <div
      v-else
      class="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <AppCard
        v-for="app in filteredApps"
        :key="app.id"
        :app="app"
        :preferred-os="activePlatform === 'all' ? detectedOs : activePlatform"
      />
    </div>

    <!-- Compact UI Theme Preview Strip (for effortless live switching) -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-elevated/60 px-4 py-3 text-xs"
    >
      <div class="flex items-center gap-2 text-muted">
        <UIcon name="i-lucide-palette" class="size-4 text-primary" />
        <span>Preview UI styles instantly:</span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        <NuxtLink
          v-for="t in themes"
          :key="t.id"
          :to="t.route"
          class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-all"
          :class="
            uiTheme === t.id
              ? 'bg-primary text-white shadow-xs'
              : 'bg-muted/80 text-muted hover:text-highlighted'
          "
          @click="setUiTheme(t.id)"
        >
          <UIcon :name="t.icon" class="size-3.5" />
          <span>{{ t.shortName }}</span>
          <span class="font-mono text-[10px] opacity-75">{{ t.route }}</span>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
