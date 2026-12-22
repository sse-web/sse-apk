<script setup lang="ts">
import type { ApkAppDTO } from "../../shared/types/apk";

const { user, loading: authLoading } = useApkAuth();
const toast = useToast();

const apps = ref<ApkAppDTO[]>([]);
const loading = ref(true);
const mongoConfigured = ref(true);
const syncingAll = ref(false);
const busySlug = ref<string | null>(null);

async function loadStudioApps() {
  if (!user.value?.isAdmin) {
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const data = await $fetch<{
      apps: ApkAppDTO[];
      mongoConfigured: boolean;
    }>("/api/admin/apps");
    apps.value = data.apps || [];
    mongoConfigured.value = data.mongoConfigured !== false;
  } catch {
    apps.value = [];
  } finally {
    loading.value = false;
  }
}

watch(
  () => [authLoading.value, user.value?.isAdmin],
  ([isLoading]) => {
    if (!isLoading) void loadStudioApps();
  },
  { immediate: true }
);

async function handleSyncAll() {
  syncingAll.value = true;
  try {
    const res = await $fetch<{ syncedApps: number }>("/api/admin/sync", {
      method: "POST",
      body: {},
    });
    await loadStudioApps();
    toast.add({
      title: "GitHub Sync Complete",
      description: `Refreshed ${res.syncedApps} live-synced app(s).`,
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
    syncingAll.value = false;
  }
}

async function toggleField(app: ApkAppDTO, field: "published" | "featured") {
  busySlug.value = app.slug;
  try {
    await $fetch("/api/admin/apps", {
      method: "PATCH",
      body: { slug: app.slug, [field]: !app[field] },
    });
    await loadStudioApps();
    toast.add({
      title: "Updated",
      description: `${app.name} ${field} status updated.`,
      color: "success",
    });
  } catch {
    toast.add({
      title: "Update Failed",
      description: "Could not save change.",
      color: "error",
    });
  } finally {
    busySlug.value = null;
  }
}

async function deleteApp(app: ApkAppDTO) {
  if (
    !window.confirm(
      `Delete "${app.name}" permanently from SSE Store? This cannot be undone.`
    )
  ) {
    return;
  }
  busySlug.value = app.slug;
  try {
    await $fetch(`/api/admin/apps?slug=${encodeURIComponent(app.slug)}`, {
      method: "DELETE",
    });
    await loadStudioApps();
    toast.add({
      title: "Deleted",
      description: `${app.name} removed from SSE Store.`,
      color: "warning",
    });
  } catch {
    toast.add({
      title: "Delete Failed",
      description: "Could not delete app.",
      color: "error",
    });
  } finally {
    busySlug.value = null;
  }
}

const totalDownloads = computed(() =>
  apps.value.reduce((s, a) => s + (a.totalDownloads || 0), 0)
);
const liveSyncedCount = computed(
  () => apps.value.filter((a) => a.githubSync?.enabled).length
);
const deprecatedBuildsTotal = computed(() =>
  apps.value.reduce(
    (s, a) => s + a.releases.filter((r) => r.isDeprecated).length,
    0
  )
);
</script>

<template>
  <div class="space-y-6">
    <div v-if="authLoading || loading" class="space-y-4">
      <USkeleton class="h-14 rounded-2xl" />
      <USkeleton class="h-48 rounded-2xl" />
    </div>

    <UCard v-else-if="!user?.isAdmin" class="mx-auto mt-10 max-w-md py-8 text-center">
      <div class="flex flex-col items-center gap-3">
        <UIcon name="i-lucide-lock" class="size-9 text-error" />
        <h1 class="text-lg font-black text-highlighted">Admin Access Required</h1>
        <p class="text-xs text-muted">
          Only SSE Admins or Heads can access Publisher Studio.
        </p>
        <UButton to="/" color="primary" label="Back to Storefront" />
      </div>
    </UCard>

    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-black tracking-tight text-highlighted sm:text-3xl">
            Publisher Studio
          </h1>
          <p class="mt-0.5 text-xs text-muted">
            Manage apps, GitHub Live Auto-Fetch, pre-releases, PNG logos, and
            deprecated version rules.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-refresh-cw"
            :loading="syncingAll"
            label="Sync All GitHub"
            @click="handleSyncAll"
          />
          <UButton
            to="/app/add"
            color="primary"
            icon="i-lucide-plus"
            label="Add New App"
          />
        </div>
      </div>

      <UAlert
        v-if="!mongoConfigured"
        color="warning"
        variant="soft"
        icon="i-lucide-database"
        title="MongoDB Not Configured"
        description="Running in read-only seed fallback mode. Configure MONGODB_URI to create or edit apps."
      />

      <!-- Stats -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <UCard :ui="{ body: 'p-4' }">
          <div class="text-xs font-semibold text-muted">Total Apps</div>
          <div class="mt-1 text-2xl font-black text-highlighted">
            {{ apps.length }}
          </div>
        </UCard>
        <UCard :ui="{ body: 'p-4' }">
          <div class="text-xs font-semibold text-muted">Live GitHub Synced</div>
          <div class="mt-1 text-2xl font-black text-info">
            {{ liveSyncedCount }}
          </div>
        </UCard>
        <UCard :ui="{ body: 'p-4' }">
          <div class="text-xs font-semibold text-muted">Total Downloads</div>
          <div class="mt-1 text-2xl font-black text-primary">
            {{ totalDownloads.toLocaleString() }}
          </div>
        </UCard>
        <UCard :ui="{ body: 'p-4' }">
          <div class="text-xs font-semibold text-muted">Deprecated Builds</div>
          <div class="mt-1 text-2xl font-black text-error">
            {{ deprecatedBuildsTotal }}
          </div>
        </UCard>
      </div>

      <!-- Apps List -->
      <div class="space-y-3">
        <UCard
          v-for="app in apps"
          :key="app.slug"
          :ui="{ body: 'flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between' }"
        >
          <div class="flex min-w-0 items-start gap-3">
            <AppIconBadge
              :name="app.name"
              :accent="app.accent"
              :icon="app.icon"
              :icon-svg="app.iconSvg"
              size="md"
            />
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <NuxtLink
                  :to="`/app/${encodeURIComponent(app.slug)}`"
                  class="text-sm font-black text-highlighted hover:text-primary"
                >
                  {{ app.name }}
                </NuxtLink>
                <UBadge
                  :color="app.published ? 'success' : 'neutral'"
                  variant="subtle"
                  size="xs"
                  :label="app.published ? 'Published' : 'Draft'"
                />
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
                  :label="app.githubSync.repo"
                />
                <UBadge
                  v-if="app.releases.filter((r) => r.isDeprecated).length > 0"
                  color="error"
                  variant="subtle"
                  size="xs"
                  icon="i-lucide-ban"
                  :label="`${app.releases.filter((r) => r.isDeprecated).length} deprecated`"
                />
              </div>
              <div class="text-xs text-muted">
                {{ app.releases.length }} build(s) ·
                {{ app.totalDownloads.toLocaleString() }} downloads ·
                /{{ app.slug }}
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :disabled="busySlug === app.slug"
              :label="app.published ? 'Unpublish' : 'Publish'"
              @click="toggleField(app, 'published')"
            />
            <UButton
              size="xs"
              :color="app.featured ? 'warning' : 'neutral'"
              variant="outline"
              icon="i-lucide-star"
              :disabled="busySlug === app.slug"
              :label="app.featured ? 'Unfeature' : 'Feature'"
              @click="toggleField(app, 'featured')"
            />
            <UButton
              :to="`/app/${encodeURIComponent(app.slug)}/edit`"
              size="xs"
              color="primary"
              variant="soft"
              icon="i-lucide-pencil"
              label="Edit"
            />
            <UButton
              size="xs"
              color="error"
              variant="ghost"
              icon="i-lucide-trash-2"
              :disabled="busySlug === app.slug"
              aria-label="Delete app"
              @click="deleteApp(app)"
            />
          </div>
        </UCard>
      </div>
    </template>
  </div>
</template>
