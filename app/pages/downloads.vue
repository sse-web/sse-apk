<script setup lang="ts">
import type { DownloadLogDTO } from "../../shared/types/apk";
import { PLATFORM_MAP, formatExtLabel } from "../../shared/utils/platforms";

const { user, loading: authLoading } = useApkAuth();
const history = ref<DownloadLogDTO[]>([]);
const loading = ref(true);

async function fetchHistory() {
  if (!user.value) {
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const data = await $fetch<{ history: DownloadLogDTO[] }>(
      "/api/downloads/history"
    );
    history.value = data.history || [];
  } catch {
    history.value = [];
  } finally {
    loading.value = false;
  }
}

watch(
  () => [authLoading.value, user.value?.sub],
  ([isLoading]) => {
    if (!isLoading) void fetchHistory();
  },
  { immediate: true }
);

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-black tracking-tight text-highlighted sm:text-3xl">
          My Downloads
        </h1>
        <p class="mt-0.5 text-xs text-muted">
          Your personal download history with automatic new-version checks.
        </p>
      </div>
      <UButton
        to="/"
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-store"
        label="Browse Store"
      />
    </div>

    <div v-if="authLoading || loading" class="space-y-3">
      <USkeleton v-for="n in 4" :key="n" class="h-20 rounded-2xl" />
    </div>

    <UCard v-else-if="!user" class="py-10 text-center">
      <div class="mx-auto flex max-w-sm flex-col items-center gap-3">
        <UIcon name="i-lucide-lock" class="size-9 text-primary" />
        <div class="text-base font-extrabold text-highlighted">
          Sign in to view your download history
        </div>
        <p class="text-xs text-muted">
          Track installed versions and get notified when a newer release is
          available.
        </p>
        <UButton
          to="/api/auth/login?next=%2Fdownloads"
          external
          color="primary"
          icon="i-lucide-log-in"
          label="Sign in with SSE Accounts"
        />
      </div>
    </UCard>

    <UCard v-else-if="history.length === 0" class="py-10 text-center">
      <div class="mx-auto flex max-w-sm flex-col items-center gap-3">
        <UIcon name="i-lucide-download" class="size-9 text-muted" />
        <div class="text-base font-extrabold text-highlighted">
          No downloads yet
        </div>
        <p class="text-xs text-muted">
          Once you download an app from SSE Store, it will appear here with update
          status checks.
        </p>
        <UButton
          to="/"
          color="primary"
          variant="soft"
          label="Explore Apps"
        />
      </div>
    </UCard>

    <div v-else class="space-y-3">
      <UCard
        v-for="item in history"
        :key="item.id"
        :ui="{ body: 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between' }"
      >
        <div class="min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <NuxtLink
              :to="`/app/${encodeURIComponent(item.appSlug)}`"
              class="text-sm font-extrabold text-highlighted hover:text-primary"
            >
              {{ item.appName }}
            </NuxtLink>
            <UBadge color="neutral" variant="soft" size="xs" :label="`v${item.version}`" />
            <UBadge
              color="neutral"
              variant="outline"
              size="xs"
              class="inline-flex items-center gap-1"
            >
              <PlatformIcon :platform="item.platform" class="size-3" />
              <span>{{ PLATFORM_MAP[item.platform].shortLabel }}</span>
            </UBadge>
            <UBadge
              color="primary"
              variant="subtle"
              size="xs"
              :label="formatExtLabel(item.fileFormat)"
            />
            <UBadge
              v-if="item.updateAvailable && item.latestVersion"
              color="warning"
              variant="subtle"
              size="xs"
              icon="i-lucide-sparkles"
              :label="`Update v${item.latestVersion} available`"
            />
          </div>
          <div class="truncate font-mono text-[11px] text-muted">
            {{ item.fileName }} · {{ formatDate(item.downloadedAt) }}
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <UButton
            v-if="item.updateAvailable && item.latestReleaseId"
            :to="`/api/download?app=${encodeURIComponent(item.appSlug)}&release=${encodeURIComponent(item.latestReleaseId)}`"
            external
            color="primary"
            size="xs"
            icon="i-lucide-download"
            :label="`Get v${item.latestVersion}`"
          />
          <UButton
            :to="`/app/${encodeURIComponent(item.appSlug)}`"
            color="neutral"
            variant="outline"
            size="xs"
            label="Open App"
          />
        </div>
      </UCard>
    </div>
  </div>
</template>
