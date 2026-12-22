<script setup lang="ts">
import { PLATFORM_MAP, formatExtLabel } from "../../../../shared/utils/platforms";

const props = defineProps<{
  slug: string;
}>();

const slugRef = computed(() => props.slug);
const {
  user,
  app,
  pending,
  error,
  selectedPlatform,
  selectedEdition,
  channelFilter,
  releaseSearch,
  openAccordionValues,
  qrRelease,
  qrOpen,
  syncing,
  deprecateModalOpen,
  savingDeprecated,
  draftDeprecatedRules,
  availablePlatforms,
  availableEditions,
  primaryDownload,
  allVersionGroups,
  allKnownVersions,
  channelTabs,
  latestGroup,
  olderGroups,
  olderAccordionItems,
  expandAllOlder,
  collapseAllOlder,
  formatDate,
  buildDownloadUrl,
  handleShare,
  handleSyncGitHub,
  saveDeprecatedRules,
} = useAppDetail(slugRef);

const primaryArchs = computed(() => {
  if (!app.value) return "universal";
  const set = new Set(
    app.value.releases.filter((r) => !r.isDeprecated).map((r) => r.arch)
  );
  return Array.from(set).join(", ") || "universal";
});

const showDownloadPicker = ref(false);
const latestActiveBuilds = computed(() => {
  if (!app.value || !primaryDownload.value) return [];
  const ver = primaryDownload.value.version;
  return app.value.releases.filter((r) => r.version === ver && !r.isDeprecated);
});
</script>

<template>
  <!-- Loading -->
  <div v-if="pending && !app" class="space-y-5">
    <div class="h-52 animate-pulse rounded-3xl bg-elevated ring-1 ring-default" />
    <div class="grid gap-5 lg:grid-cols-12">
      <div class="h-64 animate-pulse rounded-3xl bg-elevated ring-1 ring-default lg:col-span-8" />
      <div class="h-44 animate-pulse rounded-3xl bg-elevated ring-1 ring-default lg:col-span-4" />
    </div>
  </div>

  <!-- Error -->
  <div v-else-if="error || !app" class="py-16 text-center">
    <UIcon name="i-lucide-package-x" class="mx-auto size-12 text-muted/60" />
    <h1 class="mt-3 text-xl font-bold text-highlighted">App not found</h1>
    <p class="mt-1 text-sm text-muted">
      {{ error?.message || "This app may have been removed or unpublished." }}
    </p>
    <UButton to="/expressive" color="primary" class="mt-5 rounded-full" icon="i-lucide-arrow-left">
      Back to Store
    </UButton>
  </div>

  <!-- ======================================================================
       CONCEPT C: EXPRESSIVE AURORA (Ambient Hero Banner + Soft Rounded Cards)
       ====================================================================== -->
  <div v-else class="space-y-6">
    <!-- Breadcrumb + Admin Actions -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <nav class="flex items-center gap-1.5 text-xs text-muted">
        <NuxtLink to="/expressive" class="hover:text-highlighted transition-colors">Apps</NuxtLink>
        <UIcon name="i-lucide-chevron-right" class="size-3.5 opacity-60" />
        <span>{{ app.category || "Store" }}</span>
        <UIcon name="i-lucide-chevron-right" class="size-3.5 opacity-60" />
        <span class="font-semibold text-highlighted">{{ app.name }}</span>
      </nav>

      <div v-if="user?.isAdmin" class="flex flex-wrap items-center gap-1.5">
        <UButton
          v-if="app.githubSync?.enabled"
          color="neutral"
          variant="soft"
          size="xs"
          icon="i-lucide-refresh-cw"
          class="rounded-full"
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
          class="rounded-full"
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
          class="rounded-full"
        >
          Edit
        </UButton>
      </div>
    </div>

    <!-- Ambient Icon-Tinted Hero Banner (Exact Concept C Hero) -->
    <section
      class="relative overflow-hidden rounded-3xl border border-default bg-elevated p-5 sm:p-7"
    >
      <div
        class="pointer-events-none absolute inset-0 opacity-20 dark:opacity-35"
        :style="{
          background: `radial-gradient(85% 110% at 85% 0%, ${app.accent || '#8b5cf6'}, transparent 65%), radial-gradient(60% 90% at 10% 0%, #6366f1, transparent 60%)`,
        }"
      />

      <div class="relative space-y-5">
        <div class="flex items-center gap-4">
          <AppIconBadge
            :name="app.name"
            :icon="app.icon"
            :icon-svg="app.iconSvg"
            :accent="app.accent"
            size="xl"
          />
          <div class="min-w-0 flex-1">
            <h1 class="truncate text-2xl font-extrabold tracking-tight text-highlighted sm:text-3xl">
              {{ app.name }}
            </h1>
            <p class="mt-0.5 text-sm text-muted">
              {{ app.tagline || app.category || "SSE Ecosystem App" }}
            </p>
            <div class="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
              <span v-if="primaryDownload" class="font-medium text-default">
                {{ primaryDownload.fileSizeLabel }}
              </span>
              <span v-if="primaryDownload">·</span>
              <span>{{ app.totalDownloads }} downloads</span>
              <span>·</span>
              <span>{{ allVersionGroups.length }} releases</span>
            </div>
          </div>
        </div>

        <!-- Single-Row Expressive Violet CTA + Scan to Install + Share -->
        <div class="flex flex-wrap items-center gap-2.5">
          <button
            v-if="primaryDownload && latestActiveBuilds.length > 1"
            type="button"
            class="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-violet-600/25 transition-all hover:bg-violet-500 active:scale-[0.99] sm:flex-none"
            @click="showDownloadPicker = true"
          >
            <UIcon name="i-lucide-download" class="size-4.5" />
            <span class="truncate">
              Download v{{ primaryDownload.version }} ({{ latestActiveBuilds.length }} builds)
            </span>
          </button>
          <a
            v-else-if="primaryDownload"
            :href="buildDownloadUrl(primaryDownload)"
            class="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-violet-600/25 transition-all hover:bg-violet-500 active:scale-[0.99] sm:flex-none"
          >
            <UIcon name="i-lucide-download" class="size-4.5" />
            <span class="truncate">
              Download Latest v{{ primaryDownload.version }}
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
            class="flex h-11.5 items-center justify-center gap-2 rounded-2xl border border-default bg-elevated/90 px-3.5 text-xs font-semibold text-highlighted backdrop-blur-sm transition-colors hover:bg-muted"
            @click="qrRelease = primaryDownload"
          >
            <UIcon name="i-lucide-qr-code" class="size-4.5" />
            <span class="hidden sm:inline">Scan to install</span>
          </button>

          <button
            type="button"
            aria-label="Share"
            class="flex size-11.5 shrink-0 items-center justify-center rounded-2xl border border-default bg-elevated/90 text-highlighted backdrop-blur-sm transition-colors hover:bg-muted"
            @click="handleShare"
          >
            <UIcon name="i-lucide-share-2" class="size-4.5" />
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
          class="shrink-0 flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
          :class="
            channelFilter === tab.id
              ? 'bg-violet-600 text-white shadow-sm shadow-violet-600/25 dark:bg-violet-500'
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
        placeholder="Search versions..."
        size="sm"
        class="w-full sm:w-56"
        :ui="{ base: 'rounded-full' }"
      />
    </div>

    <!-- 2-Column Content Grid (8 cols Releases + 4 cols App Info — Exact Concept C Desktop) -->
    <div class="grid gap-6 lg:grid-cols-12 lg:items-start">
      <div class="space-y-6 lg:col-span-8 min-w-0">
        <!-- Platform / Edition Filters -->
        <div
          v-if="availablePlatforms.length > 1 || availableEditions.length > 1"
          class="flex flex-wrap items-center gap-2"
        >
          <div v-if="availablePlatforms.length > 1" class="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <UButton
              size="xs"
              color="neutral"
              class="rounded-full"
              :variant="selectedPlatform === 'all' ? 'solid' : 'soft'"
              @click="selectedPlatform = 'all'"
            >
              All OS
            </UButton>
            <UButton
              v-for="p in availablePlatforms"
              :key="p"
              size="xs"
              color="neutral"
              class="rounded-full"
              :variant="selectedPlatform === p ? 'solid' : 'soft'"
              @click="selectedPlatform = p"
            >
              {{ PLATFORM_MAP[p]?.shortLabel || p }}
            </UButton>
          </div>
          <div v-if="availableEditions.length > 1" class="flex items-center gap-1">
            <UButton
              size="xs"
              color="neutral"
              class="rounded-full"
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
              class="rounded-full"
              :variant="selectedEdition === ed ? 'soft' : 'ghost'"
              @click="selectedEdition = ed"
            >
              {{ ed }}
            </UButton>
          </div>
        </div>

        <!-- Soft Purple-Tinted Latest Release Card -->
        <AppDetailsExtras :app="app" />

          <section
          v-if="latestGroup"
          class="rounded-3xl border border-violet-500/30 bg-violet-500/[0.05] p-5 dark:bg-violet-500/[0.09]"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span class="flex size-6 items-center justify-center rounded-full bg-violet-600 text-white">
                <UIcon name="i-lucide-check" class="size-3.5" />
              </span>
              <h2 class="text-sm font-bold text-highlighted sm:text-base">
                Latest Release · v{{ latestGroup.version }} (Stable)
              </h2>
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

        <!-- Previous Versions Accordion (Exact Concept C Rounded Cards + Lock Icons) -->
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
                <div class="flex flex-wrap items-center gap-2 min-w-0">
                  <span class="text-sm font-semibold text-highlighted">
                    v{{ item.group.version }}
                  </span>
                  <span v-if="!item.group.isDeprecated && !item.group.isPrerelease" class="text-xs text-muted">
                    (Stable) · {{ formatDate(item.group.createdAt) }}
                  </span>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <UBadge
                    v-if="item.group.isDeprecated"
                    color="error"
                    variant="soft"
                    size="xs"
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
                  <UIcon
                    v-if="item.group.isDeprecated"
                    name="i-lucide-lock"
                    class="size-4 text-muted"
                  />
                </div>
              </div>
            </template>

            <template #content="{ item }">
              <div class="space-y-3 border-t border-default pt-3">
                <UAlert
                  v-if="item.group.isDeprecated"
                  color="error"
                  variant="soft"
                  icon="i-lucide-lock"
                  title="Deprecated build — download disabled"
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

        <div
          v-if="!latestGroup && olderGroups.length === 0"
          class="rounded-3xl border border-dashed border-default p-10 text-center text-xs text-muted"
        >
          No releases match your current filters.
        </div>
      </div>

      <!-- RIGHT APP INFO CARD (4 cols — Exact Concept C Desktop Right Panel) -->
      <aside class="space-y-4 lg:col-span-4 lg:sticky lg:top-8">
        <div class="rounded-3xl border border-default bg-elevated p-5">
          <h3 class="text-sm font-bold text-highlighted">App Info</h3>
          <dl class="mt-4 space-y-3 text-xs">
            <div>
              <dt class="text-muted">Package</dt>
              <dd class="mt-0.5 font-mono text-highlighted">{{ app.slug }}</dd>
            </div>
            <div>
              <dt class="text-muted">Architecture</dt>
              <dd class="mt-0.5 font-mono text-highlighted">{{ primaryArchs }}</dd>
            </div>
            <div>
              <dt class="text-muted">Platforms</dt>
              <dd class="mt-1 flex flex-wrap gap-1.5">
                <span
                  v-for="p in availablePlatforms"
                  :key="p"
                  class="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-highlighted"
                >
                  <PlatformIcon :platform="p" class="size-3" />
                  {{ PLATFORM_MAP[p]?.shortLabel }}
                </span>
              </dd>
            </div>
            <div v-if="app.githubUrl">
              <dt class="text-muted">Source Repository</dt>
              <dd class="mt-1">
                <a
                  :href="app.githubUrl"
                  target="_blank"
                  class="inline-flex items-center gap-1.5 font-medium text-violet-600 hover:underline dark:text-violet-400"
                >
                  <UIcon name="i-lucide-github" class="size-3.5" />
                  <span>Open on GitHub</span>
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>

    <!-- QR Modal -->
    <QrDownloadModal
      v-if="qrRelease && app"
      v-model:open="qrOpen"
      :app-name="app.name"
      :version="qrRelease.version"
      :file-name="qrRelease.fileName"
      :download-path="buildDownloadUrl(qrRelease)"
    />

    <!-- Admin Deprecation Modal -->
    <UModal
      v-model:open="deprecateModalOpen"
      title="Manage Deprecated Versions"
      description="Block exact versions or wildcard ranges (e.g. v1.x, v1.1.x)."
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
          <UButton color="neutral" variant="ghost" @click="deprecateModalOpen = false">
            Cancel
          </UButton>
          <UButton
            color="error"
            icon="i-lucide-shield-ban"
            :loading="savingDeprecated"
            @click="saveDeprecatedRules"
          >
            Save Rules
          </UButton>
        </div>
      </template>
    </UModal>

    <DownloadPickerModal
      v-if="app"
      v-model:open="showDownloadPicker"
      :app="app"
      :releases="latestActiveBuilds"
      :build-download-url="buildDownloadUrl"
      @select-qr="(rel) => (qrRelease = rel)"
    />
  </div>
</template>
