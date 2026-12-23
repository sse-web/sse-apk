<script setup lang="ts">
import type { ApkAppDTO, PlatformId } from "../../shared/types/apk";
import { PLATFORMS, PLATFORM_MAP } from "../../shared/utils/platforms";

const { user, detectedOs, osReady } = useApkAuth();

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
      const hay = `${app.name} ${app.slug} ${app.tagline} ${app.description} ${app.developerName} ${app.category} ${(app.tags || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

const totalDownloads = computed(() =>
  apps.value.reduce((acc, a) => acc + (a.totalDownloads || 0), 0)
);

const recommendedApps = computed(() => {
  const recs = apps.value.filter((a) => a.recommended || a.featured);
  return recs.length > 0 ? recs.slice(0, 6) : apps.value.slice(0, 4);
});
</script>

<template>
  <div class="space-y-6 min-w-0">
    <!-- Clean Default Nuxt UI Header -->
    <section class="space-y-4">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
            App Store
          </h1>
          <p class="mt-0.5 text-sm text-muted">
            Verified builds for
            {{ osReady ? PLATFORM_MAP[detectedOs]?.label : "your device" }} and
            all platforms.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Search apps or developers..."
            size="md"
            class="flex-1 sm:w-64"
          />
          <UButton
            v-if="user"
            to="/studio"
            color="primary"
            size="md"
            icon="i-lucide-plus"
          >
            <span class="hidden sm:inline">Publish App</span>
          </UButton>
        </div>
      </div>

      <!-- OS Filter Rail -->
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <UButton
            size="xs"
            :color="activePlatform === 'all' ? 'primary' : 'neutral'"
            :variant="activePlatform === 'all' ? 'solid' : 'outline'"
            class="shrink-0 rounded-full"
            @click="activePlatform = 'all'"
          >
            All Platforms
          </UButton>
          <UButton
            v-for="p in PLATFORMS.filter((x) => x.id !== 'other')"
            :key="p.id"
            size="xs"
            :color="activePlatform === p.id ? 'primary' : 'neutral'"
            :variant="activePlatform === p.id ? 'solid' : 'outline'"
            class="shrink-0 rounded-full"
            @click="activePlatform = p.id"
          >
            <template #leading>
              <PlatformIcon :platform="p.id" class="size-3.5" />
            </template>
            {{ p.shortLabel }}
          </UButton>
        </div>

        <div class="hidden md:flex items-center gap-2 text-xs text-muted shrink-0">
          <span>{{ apps.length }} apps</span>
          <span>·</span>
          <span>{{ totalDownloads }} downloads</span>
        </div>
      </div>
    </section>

    <!-- Category Pills -->
    <div
      v-if="categories.length > 1"
      class="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
    >
      <UButton
        size="xs"
        color="neutral"
        :variant="activeCategory === 'all' ? 'soft' : 'ghost'"
        class="shrink-0 rounded-full"
        @click="activeCategory = 'all'"
      >
        All Categories
      </UButton>
      <UButton
        v-for="cat in categories"
        :key="cat"
        size="xs"
        color="neutral"
        :variant="activeCategory === cat ? 'soft' : 'ghost'"
        class="shrink-0 rounded-full"
        @click="activeCategory = cat"
      >
        {{ cat }}
      </UButton>
    </div>

    <!-- Recommended for You Showcase -->
    <section
      v-if="!search.trim() && activeCategory === 'all' && recommendedApps.length > 0"
      class="space-y-3"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-sparkles" class="size-4 text-primary" />
          <h2 class="text-sm font-extrabold tracking-tight text-highlighted uppercase">
            Recommended for You
          </h2>
        </div>
        <span class="text-xs text-muted">Curated SSE Apps</span>
      </div>
      <div
        class="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 no-scrollbar sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4"
      >
        <NuxtLink
          v-for="rec in recommendedApps"
          :key="`rec-${rec.slug}`"
          :to="`/app/${rec.slug}`"
          :class="[
            'group flex shrink-0 snap-start items-center gap-3 overflow-hidden rounded-2xl border border-default bg-elevated/80 p-3.5 transition hover:border-primary/50 hover:shadow-sm sm:w-auto',
            recommendedApps.length === 1 ? 'w-full' : 'w-[260px]',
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
              {{ rec.tagline || rec.developerName || rec.category }}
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
      <USkeleton
        v-for="i in 6"
        :key="i"
        class="h-44 rounded-2xl"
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
  </div>
</template>
