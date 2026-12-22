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

const shortSha = computed(() => {
  const s = primaryDownload.value?.sha256;
  return s ? `${s.slice(0, 12)}...` : "Verified";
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
  <div v-if="pending && !app" class="grid gap-6 lg:grid-cols-12">
    <div class="h-80 animate-pulse rounded-xl border border-default bg-elevated lg:col-span-4" />
    <div class="h-80 animate-pulse rounded-xl border border-default bg-elevated lg:col-span-8" />
  </div>

  <!-- Error -->
  <div v-else-if="error || !app" class="py-16 text-center">
    <UIcon name="i-lucide-package-x" class="mx-auto size-12 text-muted/60" />
    <h1 class="mt-3 text-xl font-bold text-highlighted">App not found</h1>
    <p class="mt-1 text-sm text-muted">
      {{ error?.message || "This app may have been removed or unpublished." }}
    </p>
    <UButton to="/linear" color="neutral" class="mt-5" icon="i-lucide-arrow-left">
      Back to Registry
    </UButton>
  </div>

  <!-- ======================================================================
       CONCEPT B: LINEAR / VERCEL PRECISION (2-Column Sticky Sidebar + Timeline)
       ====================================================================== -->
  <div v-else class="space-y-5">
    <!-- Top Path Breadcrumb + Admin Controls -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default pb-3">
      <div class="flex items-center gap-2 font-mono text-xs text-muted">
        <NuxtLink to="/linear" class="hover:text-highlighted transition-colors">Apps</NuxtLink>
        <span class="opacity-40">/</span>
        <span class="text-highlighted font-medium">{{ app.name }}</span>
        <span class="opacity-40">/</span>
        <span class="rounded border border-default bg-muted/60 px-1.5 py-0.5 text-[10px] text-highlighted">
          {{ primaryDownload ? `v${primaryDownload.version}` : "releases" }}
        </span>
      </div>

      <div v-if="user?.isAdmin" class="flex flex-wrap items-center gap-1.5">
        <UButton
          v-if="app.githubSync?.enabled"
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-refresh-cw"
          :loading="syncing"
          @click="handleSyncGitHub"
        >
          Sync
        </UButton>
        <UButton
          color="warning"
          variant="soft"
          size="xs"
          icon="i-lucide-shield-ban"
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
        >
          Edit
        </UButton>
      </div>
    </div>

    <!-- Main 2-Column Split -->
    <div class="grid gap-6 lg:grid-cols-12 lg:items-start">
      <!-- LEFT STICKY APP SIDEBAR (4 cols) -->
      <aside class="space-y-4 lg:col-span-4 lg:sticky lg:top-20 lg:border-r lg:border-default lg:pr-6">
        <div class="flex items-center gap-3.5 lg:flex-col lg:items-start">
          <AppIconBadge
            :name="app.name"
            :icon="app.icon"
            :icon-svg="app.iconSvg"
            :accent="app.accent"
            size="lg"
          />
          <div class="min-w-0">
            <h1 class="text-2xl font-bold tracking-tight text-highlighted">
              {{ app.name }}
            </h1>
            <p class="mt-1 text-xs leading-relaxed text-muted">
              {{ app.tagline || app.description || "Verified multi-platform release." }}
            </p>
          </div>
        </div>

        <!-- Compact Mono Version Pill -->
        <div
          v-if="primaryDownload"
          class="inline-flex items-center gap-1.5 rounded-md border border-default bg-muted/60 px-2.5 py-1 font-mono text-[11px] text-muted"
        >
          <span class="text-highlighted font-semibold">v{{ primaryDownload.version }}</span>
          <span>·</span>
          <span>Stable</span>
          <span>·</span>
          <span class="text-emerald-500">Latest</span>
        </div>

        <!-- Solid White (Dark Mode) / Solid Black (Light Mode) Primary Download CTA -->
        <div class="space-y-2">
          <button
            v-if="primaryDownload && latestActiveBuilds.length > 1"
            type="button"
            class="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-zinc-950"
            @click="showDownloadPicker = true"
          >
            <span>
              Download v{{ primaryDownload.version }} ({{ latestActiveBuilds.length }} builds)
            </span>
            <UIcon name="i-lucide-chevron-down" class="size-3.5" />
          </button>
          <a
            v-else-if="primaryDownload"
            :href="buildDownloadUrl(primaryDownload)"
            class="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-zinc-950"
          >
            <span>
              Download {{ formatExtLabel(primaryDownload.fileFormat).toUpperCase().replace(".", "") }} ({{ primaryDownload.fileSize }})
            </span>
            <UIcon name="i-lucide-download" class="size-3.5" />
          </a>
          <div
            v-else
            class="flex w-full items-center justify-center gap-2 rounded-lg border border-default bg-muted/50 px-4 py-2.5 text-xs text-muted"
          >
            <UIcon name="i-lucide-ban" class="size-3.5" />
            No active builds
          </div>

          <!-- 3-Button Action Row: QR Code | Share | View Source -->
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-if="primaryDownload"
              type="button"
              class="flex items-center justify-center gap-1.5 rounded-lg border border-default bg-elevated px-2.5 py-1.5 text-[11px] font-medium text-default transition-colors hover:border-accented hover:text-highlighted"
              @click="qrRelease = primaryDownload"
            >
              <UIcon name="i-lucide-qr-code" class="size-3.5" />
              <span>QR Code</span>
            </button>
            <button
              type="button"
              class="flex items-center justify-center gap-1.5 rounded-lg border border-default bg-elevated px-2.5 py-1.5 text-[11px] font-medium text-default transition-colors hover:border-accented hover:text-highlighted"
              @click="handleShare"
            >
              <UIcon name="i-lucide-share-2" class="size-3.5" />
              <span>Share</span>
            </button>
            <a
              v-if="app.githubUrl"
              :href="app.githubUrl"
              target="_blank"
              class="flex items-center justify-center gap-1.5 rounded-lg border border-default bg-elevated px-2.5 py-1.5 text-[11px] font-medium text-default transition-colors hover:border-accented hover:text-highlighted"
            >
              <span>Source</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3" />
            </a>
          </div>
        </div>

        <!-- Monospace Technical Specs Box (Exact Concept B Left Table) -->
        <dl class="divide-y divide-default rounded-xl border border-default bg-elevated px-3.5 py-1 text-xs">
          <div class="flex items-center justify-between gap-2 py-2.5">
            <dt class="text-muted">Architecture</dt>
            <dd class="font-mono text-highlighted truncate">{{ primaryArchs }}</dd>
          </div>
          <div class="flex items-center justify-between gap-2 py-2.5">
            <dt class="text-muted">Package</dt>
            <dd class="font-mono text-highlighted truncate">{{ app.slug }}</dd>
          </div>
          <div class="flex items-center justify-between gap-2 py-2.5">
            <dt class="text-muted">SHA-256</dt>
            <dd class="font-mono text-highlighted truncate">{{ shortSha }}</dd>
          </div>
          <div class="flex items-center justify-between gap-2 py-2.5">
            <dt class="text-muted">Downloads</dt>
            <dd class="font-mono text-highlighted">{{ app.totalDownloads }}</dd>
          </div>
          <div class="flex items-center justify-between gap-2 py-2.5">
            <dt class="text-muted">Versions</dt>
            <dd class="font-mono text-highlighted">{{ allVersionGroups.length }}</dd>
          </div>
          <div v-if="latestGroup" class="flex items-center justify-between gap-2 py-2.5">
            <dt class="text-muted">Updated</dt>
            <dd class="font-mono text-highlighted">{{ formatDate(latestGroup.createdAt) }}</dd>
          </div>
        </dl>
      </aside>

      <!-- RIGHT RELEASE TIMELINE (8 cols) -->
      <div class="space-y-5 lg:col-span-8 min-w-0">
        <!-- Underline Tabs + Search -->
        <div class="flex flex-col gap-3 border-b border-default sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-center gap-4 overflow-x-auto no-scrollbar">
            <button
              v-for="tab in channelTabs"
              :key="tab.id"
              type="button"
              class="shrink-0 relative pb-2.5 text-xs font-medium transition-colors"
              :class="
                channelFilter === tab.id
                  ? 'text-highlighted after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-highlighted'
                  : 'text-muted hover:text-highlighted'
              "
              @click="channelFilter = tab.id"
            >
              <span>{{ tab.id === "all" ? "All Releases" : tab.label }}</span>
              <span class="ml-1 font-mono text-[10px] opacity-60">{{ tab.count }}</span>
            </button>
          </div>

          <div class="pb-2">
            <UInput
              v-model="releaseSearch"
              icon="i-lucide-search"
              placeholder="Filter releases..."
              size="xs"
              class="w-full sm:w-48"
            />
          </div>
        </div>

        <!-- Platform / Edition Filters -->
        <div
          v-if="availablePlatforms.length > 1 || availableEditions.length > 1"
          class="flex flex-wrap items-center gap-2"
        >
          <div v-if="availablePlatforms.length > 1" class="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <UButton
              size="xs"
              color="neutral"
              :variant="selectedPlatform === 'all' ? 'solid' : 'ghost'"
              @click="selectedPlatform = 'all'"
            >
              All OS
            </UButton>
            <UButton
              v-for="p in availablePlatforms"
              :key="p"
              size="xs"
              color="neutral"
              :variant="selectedPlatform === p ? 'solid' : 'ghost'"
              @click="selectedPlatform = p"
            >
              {{ PLATFORM_MAP[p]?.shortLabel || p }}
            </UButton>
          </div>
          <div v-if="availableEditions.length > 1" class="flex items-center gap-1">
            <UButton
              size="xs"
              color="neutral"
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
              :variant="selectedEdition === ed ? 'soft' : 'ghost'"
              @click="selectedEdition = ed"
            >
              {{ ed }}
            </UButton>
          </div>
        </div>

        <!-- Latest Stable Section (Top Emerald 2px Bar — Exact Concept B Hero Card) -->
        <AppDetailsExtras :app="app" />

          <section v-if="latestGroup" class="space-y-2.5">
          <div class="text-xs font-semibold text-highlighted">Latest Stable</div>
          <div
            class="overflow-hidden rounded-xl border border-default border-t-2 border-t-emerald-500 bg-elevated"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-3">
              <div class="flex items-center gap-2">
                <span class="font-mono text-sm font-bold text-highlighted">
                  v{{ latestGroup.version }}
                </span>
                <span
                  class="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-600 ring-1 ring-emerald-500/30 dark:text-emerald-400"
                >
                  Stable · Latest
                </span>
              </div>
              <span class="font-mono text-[11px] text-muted">
                Published {{ formatDate(latestGroup.createdAt) }}
              </span>
            </div>

            <div class="space-y-4 p-4">
              <MarkdownViewer
                v-if="latestGroup.changelog"
                :content="latestGroup.changelog"
              />

              <!-- Horizontal Asset Chips (Exact Concept B Asset Row) -->
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <a
                  v-for="rel in latestGroup.releases"
                  :key="rel.id"
                  :href="buildDownloadUrl(rel)"
                  class="inline-flex items-center gap-2 rounded-lg border border-default bg-muted/60 px-3 py-1.5 font-mono text-xs text-highlighted transition-colors hover:border-emerald-500/50 hover:bg-muted"
                >
                  <PlatformIcon :platform="rel.platform" class="size-3.5 text-emerald-500" />
                  <span class="max-w-[200px] truncate">{{ rel.fileName }}</span>
                  <span class="text-muted">({{ rel.fileSizeLabel }})</span>
                  <UIcon name="i-lucide-download" class="size-3.5 text-muted" />
                </a>
              </div>

              <ChecksumVerifier
                v-for="rel in latestGroup.releases.filter((r) => r.sha256)"
                :key="`lin-chk-${rel.id}`"
                :expected-sha256="rel.sha256"
                :file-name="rel.fileName"
              />
            </div>
          </div>
        </section>

        <!-- Hairline Accordion Timeline for Older / Pre-release / Deprecated Versions -->
        <section v-if="olderGroups.length > 0" class="space-y-2.5">
          <div class="flex items-center justify-between">
            <span class="font-mono text-[11px] uppercase tracking-wider text-muted">
              Release History ({{ olderGroups.length }})
            </span>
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
              root: 'space-y-2',
              item: 'rounded-xl border border-default bg-elevated px-4 overflow-hidden',
              trigger: 'py-3 text-left',
              content: 'pb-4',
            }"
          >
            <template #default="{ item }">
              <div class="flex flex-1 items-center justify-between gap-2 pr-2 min-w-0">
                <div class="flex flex-wrap items-center gap-2 min-w-0">
                  <span class="font-mono text-xs font-bold text-highlighted">
                    v{{ item.group.version }}
                  </span>
                  <span
                    v-if="item.group.isDeprecated"
                    class="rounded-full bg-red-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-500 ring-1 ring-red-500/30"
                  >
                    Deprecated
                  </span>
                  <span
                    v-else-if="item.group.isPrerelease"
                    class="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-500 ring-1 ring-amber-500/30"
                  >
                    Pre-release
                  </span>
                  <span
                    v-else
                    class="rounded-full bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-500 ring-1 ring-emerald-500/25"
                  >
                    Stable
                  </span>
                </div>

                <div class="flex items-center gap-2 shrink-0">
                  <span
                    v-if="item.group.isDeprecated"
                    class="hidden sm:inline text-[11px] text-red-400/90"
                  >
                    Downloads blocked · Upgrade required
                  </span>
                  <span class="font-mono text-[11px] text-muted">
                    {{ formatDate(item.group.createdAt) }}
                  </span>
                </div>
              </div>
            </template>

            <template #content="{ item }">
              <div class="space-y-3 border-t border-default pt-3">
                <UAlert
                  v-if="item.group.isDeprecated"
                  color="error"
                  variant="soft"
                  icon="i-lucide-shield-ban"
                  title="Deprecated release — downloads blocked"
                  description="This version is blocked by the maintainer and returns HTTP 403 at /api/download."
                />
                <MarkdownViewer
                  v-if="item.group.changelog"
                  :content="item.group.changelog"
                />
                <div class="divide-y divide-default rounded-lg border border-default bg-default/40">
                  <div
                    v-for="rel in item.group.releases"
                    :key="rel.id"
                    class="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <PlatformIcon :platform="rel.platform" class="size-3.5 shrink-0 text-muted" />
                        <span
                          class="truncate font-mono text-xs"
                          :class="rel.isDeprecated ? 'line-through text-muted' : 'text-highlighted'"
                        >
                          {{ rel.fileName }}
                        </span>
                      </div>
                      <div class="mt-0.5 font-mono text-[11px] text-muted">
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
                    <div v-else class="flex items-center gap-1.5 shrink-0">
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
                        color="neutral"
                        variant="outline"
                        size="xs"
                        icon="i-lucide-download"
                      >
                        Download
                      </UButton>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </UAccordion>
        </section>

        <div
          v-if="!latestGroup && olderGroups.length === 0"
          class="rounded-xl border border-dashed border-default p-10 text-center text-xs text-muted"
        >
          No releases match your current filters.
        </div>
      </div>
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
