<script setup lang="ts">
import type { ApkAppDTO, PlatformId } from "../../shared/types/apk";
import {
  PLATFORM_MAP,
  pickBestReleaseForPlatform,
} from "../../shared/utils/platforms";

const props = defineProps<{
  app: ApkAppDTO;
  preferredOs: PlatformId;
}>();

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
  <NuxtLink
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
          <h3
            class="truncate text-[15px] font-bold tracking-tight text-highlighted group-hover:text-primary transition-colors"
          >
            {{ app.name }}
          </h3>
          <p class="mt-0.5 truncate text-xs text-muted">
            {{ app.developerName || app.category || "SSE App" }}
          </p>
        </div>
        <UBadge
          color="primary"
          variant="subtle"
          size="sm"
          class="shrink-0 rounded-full px-3 font-semibold"
        >
          Get
        </UBadge>
      </div>

      <p
        v-if="app.tagline || app.description"
        class="mt-3 line-clamp-2 text-xs leading-relaxed text-muted"
      >
        {{ app.tagline || cleanSummary }}
      </p>
    </div>

    <div
      class="mt-4 flex items-center justify-between gap-2 border-t border-default/60 pt-3 text-[11px] text-muted"
    >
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
