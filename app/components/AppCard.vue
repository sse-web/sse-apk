<script setup lang="ts">
import type { ApkAppDTO, PlatformId } from "../../shared/types/apk";
import {
  PLATFORM_MAP,
  formatExtLabel,
  pickBestReleaseForPlatform,
} from "../../shared/utils/platforms";

const props = defineProps<{
  app: ApkAppDTO;
  preferredOs: PlatformId;
}>();

const { isBento, isLinear, isExpressive } = useUiTheme();

function stripMarkdown(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const bestRelease = computed(() => {
  return (
    pickBestReleaseForPlatform(props.app.releases, props.preferredOs) ||
    props.app.releases.find((r) => r.isLatest && !r.isDeprecated) ||
    props.app.releases.find((r) => !r.isDeprecated) ||
    null
  );
});

const latestVersion = computed(() => bestRelease.value?.version || null);

const cleanSummary = computed(() => {
  return (
    stripMarkdown(props.app.description) ||
    props.app.tagline ||
    "Verified multi-platform release."
  );
});

const uniquePlatforms = computed<PlatformId[]>(() => {
  const seen = new Set<PlatformId>();
  for (const r of props.app.releases) {
    if (!r.isDeprecated) seen.add(r.platform);
  }
  return Array.from(seen).slice(0, 4);
});

const totalDownloadsLabel = computed(() => {
  const n = props.app.totalDownloads || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
});
</script>

<template>
  <!-- ======================================================================
       LINEAR CARD: Razor-sharp hairline developer card
       ====================================================================== -->
  <NuxtLink
    v-if="isLinear"
    :to="`/app/${app.slug}`"
    class="group flex min-w-0 max-w-full flex-col justify-between overflow-hidden rounded-xl border border-default bg-elevated p-4 transition-all hover:border-accented"
  >
    <div>
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <AppIconBadge
            :name="app.name"
            :icon="app.icon"
            :icon-svg="app.iconSvg"
            :accent="app.accent"
            size="md"
          />
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <h3 class="truncate text-sm font-semibold text-highlighted group-hover:text-primary transition-colors">
                {{ app.name }}
              </h3>
              <span
                v-if="app.githubSync?.enabled"
                class="size-1.5 shrink-0 rounded-full bg-emerald-500"
                title="GitHub Live Sync"
              />
            </div>
            <p class="mt-0.5 truncate font-mono text-[11px] text-muted">
              {{ latestVersion ? `v${latestVersion}` : "No builds" }}
              <span v-if="app.category"> · {{ app.category }}</span>
            </p>
          </div>
        </div>

        <UIcon
          name="i-lucide-arrow-up-right"
          class="size-4 shrink-0 text-muted opacity-40 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
        />
      </div>

      <p class="mt-3 line-clamp-2 text-xs leading-relaxed text-muted">
        {{ app.tagline || cleanSummary }}
      </p>
    </div>

    <div class="mt-4 flex items-center justify-between border-t border-default/70 pt-3">
      <div class="flex items-center gap-1.5 text-muted">
        <PlatformIcon
          v-for="plat in uniquePlatforms"
          :key="plat"
          :platform="plat"
          class="size-3.5"
        />
        <span class="ml-1 font-mono text-[11px]">{{ totalDownloadsLabel }} dl</span>
      </div>

      <span
        v-if="bestRelease"
        class="inline-flex items-center gap-1 rounded-md bg-highlighted px-2.5 py-1 text-[11px] font-semibold text-inverted transition-opacity group-hover:opacity-90"
      >
        <UIcon name="i-lucide-download" class="size-3" />
        {{ formatExtLabel(bestRelease.fileFormat) }}
      </span>
    </div>
  </NuxtLink>

  <!-- ======================================================================
       EXPRESSIVE CARD: Soft rounded-3xl card with dynamic ambient tint
       ====================================================================== -->
  <NuxtLink
    v-else-if="isExpressive"
    :to="`/app/${app.slug}`"
    class="group relative flex min-w-0 max-w-full flex-col justify-between overflow-hidden rounded-3xl border border-default bg-elevated p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
  >
    <div
      class="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-15 transition-opacity group-hover:opacity-25 dark:opacity-25"
      :style="{
        background: `radial-gradient(80% 100% at 20% 0%, ${app.accent || '#8b5cf6'}, transparent 75%)`,
      }"
    />

    <div class="relative">
      <div class="flex items-center gap-3.5">
        <AppIconBadge
          :name="app.name"
          :icon="app.icon"
          :icon-svg="app.iconSvg"
          :accent="app.accent"
          size="lg"
        />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <h3 class="truncate text-base font-bold tracking-tight text-highlighted">
              {{ app.name }}
            </h3>
          </div>
          <div class="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
            <span class="truncate">{{ app.category || "SSE App" }}</span>
            <span v-if="latestVersion">·</span>
            <span v-if="latestVersion" class="font-mono text-[11px] font-medium text-violet-600 dark:text-violet-400">
              v{{ latestVersion }}
            </span>
          </div>
        </div>
      </div>

      <p class="mt-3.5 line-clamp-2 text-xs leading-relaxed text-muted">
        {{ app.tagline || cleanSummary }}
      </p>
    </div>

    <div class="relative mt-5 flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 text-xs text-muted">
        <span class="inline-flex items-center gap-1 rounded-full bg-muted/80 px-2.5 py-1 text-[11px] font-medium">
          <UIcon name="i-lucide-download" class="size-3" />
          {{ totalDownloadsLabel }}
        </span>
        <div class="flex items-center gap-1">
          <PlatformIcon
            v-for="plat in uniquePlatforms"
            :key="plat"
            :platform="plat"
            class="size-3.5"
          />
        </div>
      </div>

      <span
        class="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-violet-600/25 transition-transform group-hover:scale-[1.03] dark:bg-violet-500"
      >
        Get
        <UIcon name="i-lucide-arrow-right" class="size-3.5" />
      </span>
    </div>
  </NuxtLink>

  <!-- ======================================================================
       BENTO CARD: Clean Native App Store Bento tile
       ====================================================================== -->
  <NuxtLink
    v-else
    :to="`/app/${app.slug}`"
    class="group flex min-w-0 max-w-full flex-col justify-between overflow-hidden rounded-2xl bg-elevated p-4.5 ring-1 ring-default transition-all duration-200 hover:ring-primary/40 hover:shadow-md"
  >
    <div>
      <div class="flex items-center gap-3.5">
        <AppIconBadge
          :name="app.name"
          :icon="app.icon"
          :icon-svg="app.iconSvg"
          :accent="app.accent"
          size="md"
        />
        <div class="min-w-0 flex-1">
          <h3 class="truncate text-[15px] font-bold tracking-tight text-highlighted group-hover:text-primary transition-colors">
            {{ app.name }}
          </h3>
          <p class="mt-0.5 truncate text-xs text-muted">
            {{ app.tagline || app.category || "SSE App" }}
          </p>
        </div>
        <span
          class="shrink-0 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-600 transition-colors group-hover:bg-emerald-500 group-hover:text-white dark:text-emerald-400 dark:group-hover:text-white"
        >
          Get
        </span>
      </div>

      <p
        v-if="app.description"
        class="mt-3 line-clamp-2 text-xs leading-relaxed text-muted"
      >
        {{ cleanSummary }}
      </p>
    </div>

    <div class="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-default/60 text-[11px] text-muted">
      <div class="flex items-center gap-2 min-w-0">
        <span
          v-if="latestVersion"
          class="font-mono font-semibold text-highlighted"
        >
          v{{ latestVersion }}
        </span>
        <span v-if="latestVersion">·</span>
        <span class="truncate">{{ totalDownloadsLabel }} downloads</span>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <PlatformIcon
          v-for="plat in uniquePlatforms"
          :key="plat"
          :platform="plat"
          class="size-3.5"
          :title="PLATFORM_MAP[plat]?.label"
        />
      </div>
    </div>
  </NuxtLink>
</template>
