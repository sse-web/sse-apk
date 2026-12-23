<script setup lang="ts">
import type { ApkAppDTO, DeveloperOrgDTO } from "../../../shared/types/apk";

const route = useRoute();
const { detectedOs } = useApkAuth();
const slug = computed(() => String(route.params.slug || ""));

const { data, pending, error } = await useFetch<{
  organization: DeveloperOrgDTO;
  apps: ApkAppDTO[];
  stats: { totalApps: number; totalDownloads: number };
}>(() => `/api/orgs/${encodeURIComponent(slug.value)}`, {
  key: () => `org-profile-${slug.value}`,
});

const org = computed(() => data.value?.organization || null);
const orgApps = computed(() => data.value?.apps || []);
const stats = computed(
  () => data.value?.stats || { totalApps: 0, totalDownloads: 0 }
);

useHead(() => ({
  title: org.value ? `${org.value.name} — SSE Store` : "Developer — SSE Store",
}));
</script>

<template>
  <div class="space-y-6 min-w-0">
    <div class="flex items-center gap-2">
      <UButton
        to="/"
        color="neutral"
        variant="ghost"
        size="xs"
        icon="i-lucide-arrow-left"
      >
        Back to Store
      </UButton>
    </div>

    <div v-if="pending" class="space-y-4">
      <USkeleton class="h-36 rounded-2xl" />
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <USkeleton v-for="i in 3" :key="i" class="h-44 rounded-2xl" />
      </div>
    </div>

    <UCard v-else-if="error || !org" class="mx-auto max-w-md py-10 text-center">
      <div class="flex flex-col items-center gap-3">
        <UIcon name="i-lucide-building-2" class="size-10 text-muted" />
        <h1 class="text-lg font-bold text-highlighted">Organization Not Found</h1>
        <p class="text-xs text-muted">
          This developer organization doesn't exist or has no published apps yet.
        </p>
        <UButton to="/" color="primary" label="Explore Store" />
      </div>
    </UCard>

    <template v-else>
      <!-- Organization Header Card -->
      <UCard :ui="{ body: 'p-5 sm:p-6' }">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-start gap-4 min-w-0">
            <AppIconBadge
              :name="org.name"
              :icon="org.logo"
              accent="#10b981"
              size="lg"
            />
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-xl font-extrabold tracking-tight text-highlighted sm:text-2xl">
                  {{ org.name }}
                </h1>
                <UBadge
                  v-if="org.verified"
                  color="primary"
                  variant="subtle"
                  size="xs"
                  icon="i-lucide-badge-check"
                >
                  Verified Publisher
                </UBadge>
              </div>
              <p class="text-xs font-mono text-muted">
                @{{ org.slug }}
                <span v-if="org.ownerUsername"> · Managed by @{{ org.ownerUsername }}</span>
              </p>
              <p v-if="org.description" class="text-sm text-muted pt-1 max-w-2xl">
                {{ org.description }}
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <UButton
              v-if="org.websiteUrl"
              :to="org.websiteUrl"
              target="_blank"
              size="sm"
              color="neutral"
              variant="outline"
              icon="i-lucide-globe"
            >
              Website
            </UButton>
            <UButton
              v-if="org.githubUrl"
              :to="org.githubUrl"
              target="_blank"
              size="sm"
              color="neutral"
              variant="outline"
              icon="i-lucide-github"
            >
              GitHub
            </UButton>
          </div>
        </div>

        <div class="mt-5 grid grid-cols-2 gap-3 border-t border-default pt-4 sm:grid-cols-3">
          <div>
            <div class="text-xs text-muted">Published Apps</div>
            <div class="text-lg font-extrabold text-highlighted">{{ stats.totalApps }}</div>
          </div>
          <div>
            <div class="text-xs text-muted">Total Downloads</div>
            <div class="text-lg font-extrabold text-primary">
              {{ stats.totalDownloads.toLocaleString() }}
            </div>
          </div>
          <div class="col-span-2 sm:col-span-1">
            <div class="text-xs text-muted">Publisher Status</div>
            <div class="text-sm font-bold text-highlighted mt-0.5">
              {{ org.verified ? "Official SSE Partner" : "Approved Developer" }}
            </div>
          </div>
        </div>
      </UCard>

      <!-- Published Apps Grid -->
      <section class="space-y-3">
        <h2 class="text-base font-extrabold tracking-tight text-highlighted">
          Apps by {{ org.name }} ({{ orgApps.length }})
        </h2>

        <div
          v-if="orgApps.length > 0"
          class="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <AppCard
            v-for="app in orgApps"
            :key="app.id"
            :app="app"
            :preferred-os="detectedOs"
          />
        </div>

        <UCard v-else class="py-10 text-center">
          <p class="text-sm text-muted">
            No approved apps published by this organization yet.
          </p>
        </UCard>
      </section>
    </template>
  </div>
</template>
