<script setup lang="ts">
import type { ApkAppDTO, PlatformId } from "../../shared/types/apk";
import {
  PLATFORM_MAP,
  formatExtLabel,
  pickBestReleaseForPlatform,
} from "../../shared/utils/platforms";

const props = defineProps<{
  app: ApkAppDTO;
  preferredPlatform?: PlatformId | null;
}>();

const router = useRouter();
const { user, detectedOs, osReady } = useApkAuth();

const selectedPlatform = computed<PlatformId>(() => {
  if (
    props.preferredPlatform &&
    props.app.availablePlatforms.includes(props.preferredPlatform)
  ) {
    return props.preferredPlatform;
  }
  if (osReady.value && props.app.availablePlatforms.includes(detectedOs.value)) {
    return detectedOs.value;
  }
  return props.app.availablePlatforms[0] || "android";
});

const bestRelease = computed(() => {
  return (
    pickBestReleaseForPlatform(props.app.releases, selectedPlatform.value) ||
    props.app.releases.find((r) => !r.isDeprecated) ||
    null
  );
});

const downloadCountLabel = computed(() => {
  const n = props.app.totalDownloads || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
});

function handleQuickDownload() {
  if (!bestRelease.value || bestRelease.value.isDeprecated) {
    void router.push(`/app/${encodeURIComponent(props.app.slug)}`);
    return;
  }
  const url = `/api/download?app=${encodeURIComponent(props.app.slug)}&release=${encodeURIComponent(bestRelease.value.id)}`;
  if (!user.value) {
    const nextUrl = `/app/${encodeURIComponent(props.app.slug)}?release=${encodeURIComponent(bestRelease.value.id)}&autoDownload=1`;
    void router.push(`/sign-in?next=${encodeURIComponent(nextUrl)}`);
    return;
  }
  window.location.href = url;
}
</script>

<template>
  <UCard
    class="group flex h-full flex-col transition-all duration-200 hover:-translate-y-0.5 hover:ring-1 hover:ring-primary/50"
    :ui="{
      body: 'flex flex-1 flex-col gap-4 p-5',
      footer: 'p-4 pt-0',
    }"
  >
    <!-- Header -->
    <div class="flex items-start gap-3.5">
      <AppIconBadge
        :name="app.name"
        :accent="app.accent"
        :icon="app.icon"
        :icon-svg="app.iconSvg"
        size="md"
      />
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-1.5">
          <NuxtLink
            :to="`/app/${encodeURIComponent(app.slug)}`"
            class="truncate text-base font-black tracking-tight text-highlighted transition group-hover:text-primary"
          >
            {{ app.name }}
          </NuxtLink>
          <UBadge
            v-if="app.featured"
            color="warning"
            variant="subtle"
            size="xs"
            icon="i-lucide-star"
            label="Featured"
          />
          <UBadge
            v-if="app.githubSync?.enabled"
            color="info"
            variant="subtle"
            size="xs"
            icon="i-lucide-refresh-cw"
            label="Live"
          />
        </div>

        <div class="mt-1 flex flex-wrap items-center gap-1.5">
          <UBadge color="neutral" variant="soft" size="xs" :label="app.category" />
          <UBadge
            v-if="bestRelease"
            color="primary"
            variant="subtle"
            size="xs"
            :label="`v${bestRelease.version}`"
          />
          <span class="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
            <UIcon name="i-lucide-download" class="size-3" />
            {{ downloadCountLabel }}
          </span>
        </div>
      </div>
    </div>

    <!-- Tagline -->
    <p class="line-clamp-2 flex-1 text-xs leading-relaxed text-muted">
      {{ app.tagline || "Official SSE World application release." }}
    </p>

    <!-- Platforms -->
    <div class="flex flex-wrap items-center gap-1.5">
      <UBadge
        v-for="plat in app.availablePlatforms"
        :key="plat"
        :color="plat === selectedPlatform ? 'primary' : 'neutral'"
        :variant="plat === selectedPlatform ? 'soft' : 'outline'"
        size="xs"
        class="inline-flex items-center gap-1"
      >
        <PlatformIcon :platform="plat" class="size-3" />
        <span>{{ PLATFORM_MAP[plat].shortLabel }}</span>
      </UBadge>
    </div>

    <template #footer>
      <div class="flex items-center gap-2 border-t border-muted pt-3.5">
        <UButton
          v-if="bestRelease"
          color="primary"
          variant="solid"
          size="sm"
          icon="i-lucide-download"
          class="flex-1 justify-center font-bold"
          @click="handleQuickDownload"
        >
          Download {{ formatExtLabel(bestRelease.fileFormat) }}
        </UButton>
        <UButton
          v-else
          color="neutral"
          variant="subtle"
          size="sm"
          icon="i-lucide-ban"
          label="No Active Build"
          disabled
          class="flex-1 justify-center"
        />

        <UButton
          :to="`/app/${encodeURIComponent(app.slug)}`"
          color="neutral"
          variant="outline"
          size="sm"
          trailing-icon="i-lucide-arrow-right"
          label="Details"
        />
      </div>
    </template>
  </UCard>
</template>
