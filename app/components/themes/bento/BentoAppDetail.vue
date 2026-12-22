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
</script>

<template>
  <!-- Loading -->
  <div v-if="pending && !app" class="grid gap-6 lg:grid-cols-12">
    <div class="space-y-4 lg:col-span-8">
      <div class="h-44 animate-pulse rounded-2xl bg-elevated ring-1 ring-default" />
      <div class="h-64 animate-pulse rounded-2xl bg-elevated ring-1 ring-default" />
    </div>
    <div class="space-y-4 lg:col-span-4">
      <div class="h-56 animate-pulse rounded-2xl bg-elevated ring-1 ring-default" />
    </div>
  </div>

  <!-- Error / Not Found -->
  <div v-else-if="error || !app" class="py-16 text-center">
    <UIcon name="i-lucide-package-x" class="mx-auto size-12 text-muted/60" />
    <h1 class="mt-3 text-xl font-bold text-highlighted">App not found</h1>
    <p class="mt-1 text-sm text-muted">
      {{ error?.message || "This app may have been removed or unpublished." }}
    </p>
    <UButton to="/bento" color="primary" class="mt-5" icon="i-lucide-arrow-left">
      Back to Store
    </UButton>
  </div>

  <!-- ======================================================================
       CONCEPT A: NATIVE APP STORE BENTO (2-Column Desktop + Airy Mobile)
       ====================================================================== -->
  <div v-else class="space-y-5">
    <!-- Breadcrumb + Admin Actions -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <nav class="flex items-center gap-1.5 text-xs text-muted">
        <NuxtLink to="/bento" class="hover:text-highlighted transition-colors">Store</NuxtLink>
        <UIcon name="i-lucide-chevron-right" class="size-3.5 opacity-60" />
        <span>{{ app.category || "Apps" }}</span>
        <UIcon name="i-lucide-chevron-right" class="size-3.5 opacity-60" />
        <span class="font-medium text-highlighted">{{ app.name }}</span>
      </nav>

      <div v-if="user?.isAdmin" class="flex flex-wrap items-center gap-1.5">
        <UButton
          v-if="app.githubSync?.enabled"
          color="neutral"
          variant="soft"
          size="xs"
          icon="i-lucide-refresh-cw"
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

    <!-- 2-Column Bento Grid -->
    <div class="grid gap-6 lg:grid-cols-12 lg:items-start">
      <!-- LEFT MAIN COLUMN (8 cols) -->
      <div class="space-y-5 lg:col-span-8 min-w-0">
        <!-- Open App Identity Header (No heavy double-nested box) -->
        <div class="flex items-start gap-4">
          <AppIconBadge
            :name="app.name"
            :icon-url="app.iconUrl"
            :icon-svg="app.iconSvg"
            :accent-color="app.accentColor"
            size="xl"
          />
          <div class="min-w-0 flex-1 pt-0.5">
            <h1 class="truncate text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
              {{ app.name }}
            </h1>
            <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
              <span class="font-medium text-default">{{ app.category || "SSE Labs" }}</span>
              <span v-if="app.githubSync?.enabled">·</span>
              <span
                v-if="app.githubSync?.enabled"
                class="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium"
              >
                <UIcon name="i-lucide-badge-check" class="size-3.5" />
                GitHub Verified
              </span>
            </div>
            <p
              v-if="app.tagline || app.description"
              class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted sm:text-sm"
            >
              {{ app.tagline || app.description }}
            </p>
          </div>
        </div>

        <!-- Single-Row Vibrant Emerald Download CTA + Inline QR & Share Icon Buttons -->
        <div class="flex items-center gap-2">
          <a
            v-if="primaryDownload"
            :href="buildDownloadUrl(primaryDownload)"
            class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-500/20 transition-colors hover:bg-emerald-600"
          >
            <span class="truncate">
              Download v{{ primaryDownload.version }} ({{ formatExtLabel(primaryDownload.fileFormat) }})
            </span>
            <UIcon name="i-lucide-download" class="size-4 shrink-0" />
          </a>
          <div
            v-else
            class="flex flex-1 items-center justify-center gap-2 rounded-xl bg-muted px-5 py-3 text-sm font-medium text-muted"
          >
            <UIcon name="i-lucide-ban" class="size-4" />
            No Active Build Available
          </div>

          <button
            v-if="primaryDownload"
            type="button"
            aria-label="QR Code"
            class="flex size-11.5 shrink-0 items-center justify-center rounded-xl bg-elevated text-highlighted ring-1 ring-default transition-colors hover:bg-muted"
            @click="qrRelease = primaryDownload"
          >
            <UIcon name="i-lucide-qr-code" class="size-5" />
          </button>
          <button
            type="button"
            aria-label="Share"
            class="flex size-11.5 shrink-0 items-center justify-center rounded-xl bg-elevated text-highlighted ring-1 ring-default transition-colors hover:bg-muted"
            @click="handleShare"
          >
            <UIcon name="i-lucide-share-2" class="size-5" />
          </button>
        </div>

        <!-- 4-Column Horizontal Stats Strip (Exact Concept A Bar) -->
        <div
          class="grid grid-cols-4 divide-x divide-default rounded-2xl bg-elevated py-3 text-center ring-1 ring-default"
        >
          <div class="px-2">
            <div class="flex items-center justify-center gap-1.5 text-sm font-bold text-highlighted">
              <UIcon name="i-lucide-download" class="hidden size-3.5 text-muted sm:inline" />
              <span>{{ app.totalDownloads }}</span>
            </div>
            <div class="mt-0.5 text-[11px] text-muted">Downloads</div>
          </div>

          <div class="px-2">
            <div class="flex items-center justify-center gap-1 text-sm font-bold text-highlighted">
              <PlatformIcon
                v-if="availablePlatforms[0]"
                :platform="availablePlatforms[0]"
                class="size-4 text-emerald-500"
              />
              <span class="hidden sm:inline">
                {{ availablePlatforms[0] ? PLATFORM_MAP[availablePlatforms[0]]?.shortLabel : "Multi" }}
              </span>
            </div>
            <div class="mt-0.5 text-[11px] text-muted">
              {{ availablePlatforms.length > 1 ? `${availablePlatforms.length} OS` : (availablePlatforms[0] ? PLATFORM_MAP[availablePlatforms[0]]?.shortLabel : "OS") }}
            </div>
          </div>

          <div class="px-2">
            <div class="flex items-center justify-center gap-1.5 text-sm font-bold text-highlighted">
              <UIcon name="i-lucide-layers" class="hidden size-3.5 text-muted sm:inline" />
              <span>{{ allVersionGroups.length }}</span>
            </div>
            <div class="mt-0.5 text-[11px] text-muted">Releases</div>
          </div>

          <a
            v-if="app.repoUrl"
            :href="app.repoUrl"
            target="_blank"
            class="group px-2"
          >
            <div class="flex items-center justify-center text-highlighted transition-colors group-hover:text-emerald-500">
              <UIcon name="i-lucide-github" class="size-4.5" />
            </div>
            <div class="mt-0.5 text-[11px] text-muted transition-colors group-hover:text-emerald-500">
              GitHub
            </div>
          </a>
          <div v-else class="px-2">
            <div class="flex items-center justify-center text-emerald-500">
              <UIcon name="i-lucide-shield-check" class="size-4.5" />
            </div>
            <div class="mt-0.5 text-[11px] text-muted">Verified</div>
          </div>
        </div>

        <!-- Segmented Channel Pills + Search -->
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div class="inline-flex items-center gap-1 overflow-x-auto no-scrollbar rounded-full bg-elevated p-1 ring-1 ring-default">
            <button
              v-for="tab in channelTabs"
              :key="tab.id"
              type="button"
              class="shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all"
              :class="
                channelFilter === tab.id
                  ? 'bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/35 dark:text-emerald-400'
                  : 'text-muted hover:text-highlighted'
              "
              @click="channelFilter = tab.id"
            >
              <span>{{ tab.label }}</span>
              <span class="text-[10px] opacity-70">{{ tab.count }}</span>
            </button>
          </div>

          <UInput
            v-model="releaseSearch"
            icon="i-lucide-search"
            placeholder="Search versions or files..."
            size="sm"
            class="w-full sm:w-56"
          />
        </div>

        <!-- Platform / Edition Secondary Filters -->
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

        <!-- Elevated Latest Release Card (Strict Single Latest) -->
        <AppDetailsExtras :app="app" />

          <section
          v-if="latestGroup"
          class="rounded-2xl bg-elevated p-5 ring-1 ring-default"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span class="font-mono text-base font-bold text-highlighted">
                v{{ latestGroup.version }}
              </span>
              <span
                class="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 ring-1 ring-emerald-500/30 dark:text-emerald-400"
              >
                Latest Release
              </span>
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
                class="flex flex-col gap-2.5 rounded-xl bg-muted/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <PlatformIcon :platform="rel.platform" class="size-4 shrink-0 text-emerald-500" />
                    <span class="truncate font-mono text-xs font-semibold text-highlighted">
                      {{ rel.fileName }}
                    </span>
                  </div>
                  <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                    <span>{{ rel.fileSizeLabel }}</span>
                    <span>·</span>
                    <span>{{ rel.arch }}</span>
                    <span v-if="rel.sha256">· SHA-256 Verified</span>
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
                  >
                    Download
                  </UButton>
                </div>
              </div>
            </div>

            <ChecksumVerifier
              v-for="rel in latestGroup.releases.filter((r) => r.sha256)"
              :key="`bento-chk-${rel.id}`"
              :expected-sha256="rel.sha256"
              :file-name="rel.fileName"
            />
          </div>
        </section>

        <!-- Minimal Flat Accordion Rows for Older / Pre-release / Deprecated Versions -->
        <section v-if="olderGroups.length > 0" class="space-y-2">
          <div class="flex items-center justify-between px-0.5">
            <h2 class="text-xs font-semibold uppercase tracking-wider text-muted">
              Older &amp; Other Releases ({{ olderGroups.length }})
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
              root: 'space-y-2',
              item: 'rounded-xl bg-elevated px-4 ring-1 ring-default overflow-hidden',
              trigger: 'py-3.5 text-left',
              content: 'pb-4',
            }"
          >
            <template #default="{ item }">
              <div class="flex flex-1 items-center justify-between gap-2 pr-2 min-w-0">
                <div class="flex flex-wrap items-center gap-2 min-w-0">
                  <span class="font-mono text-sm font-semibold text-highlighted">
                    v{{ item.group.version }}
                  </span>
                  <span class="text-xs text-muted">·</span>
                  <UBadge
                    v-if="item.group.isDeprecated"
                    color="error"
                    variant="soft"
                    size="xs"
                    icon="i-lucide-ban"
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
                  <span v-else class="text-xs text-muted">Stable</span>
                  <span class="hidden sm:inline text-xs text-muted">
                    · {{ formatDate(item.group.createdAt) }}
                  </span>
                </div>
                <span class="shrink-0 font-mono text-[11px] text-muted">
                  {{ item.group.releases[0]?.fileSizeLabel || "" }}
                </span>
              </div>
            </template>

            <template #content="{ item }">
              <div class="space-y-3 border-t border-default pt-3">
                <UAlert
                  v-if="item.group.isDeprecated"
                  color="error"
                  variant="soft"
                  icon="i-lucide-shield-ban"
                  title="Deprecated version — downloads disabled"
                  description="This build has been deprecated and cannot be downloaded."
                />
                <MarkdownViewer
                  v-if="item.group.changelog"
                  :content="item.group.changelog"
                />
                <div class="space-y-2">
                  <div
                    v-for="rel in item.group.releases"
                    :key="rel.id"
                    class="flex flex-col gap-2 rounded-xl bg-muted/60 p-3 sm:flex-row sm:items-center sm:justify-between"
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
                      <div class="mt-0.5 text-[11px] text-muted">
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
                        variant="soft"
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
          class="rounded-2xl border border-dashed border-default p-10 text-center text-xs text-muted"
        >
          No releases match your current filters.
        </div>
      </div>

      <!-- RIGHT TECHNICAL SIDEBAR (4 cols — Exact Concept A Right Column) -->
      <aside class="space-y-4 lg:col-span-4 lg:sticky lg:top-20">
        <!-- Quick Install & Platform Card -->
        <div
          class="relative overflow-hidden rounded-2xl bg-elevated p-5 ring-1 ring-default"
        >
          <div
            class="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full opacity-20 blur-2xl"
            :style="{ backgroundColor: app.accentColor || '#10b981' }"
          />
          <div class="relative flex items-center justify-between gap-3">
            <div>
              <div class="text-xs font-semibold text-highlighted">Supported Platforms</div>
              <p class="mt-0.5 text-[11px] text-muted">
                Verified direct installers
              </p>
            </div>
            <div class="flex items-center gap-1.5">
              <span
                v-for="p in availablePlatforms"
                :key="p"
                class="flex size-8 items-center justify-center rounded-xl bg-muted text-highlighted"
                :title="PLATFORM_MAP[p]?.label"
              >
                <PlatformIcon :platform="p" class="size-4" />
              </span>
            </div>
          </div>

          <div
            v-if="app.description"
            class="relative mt-4 border-t border-default/70 pt-3.5 text-xs leading-relaxed text-muted"
          >
            {{ app.description }}
          </div>
        </div>

        <!-- Technical Details Card (Exact Concept A Card) -->
        <div class="rounded-2xl bg-elevated p-5 ring-1 ring-default">
          <h3 class="text-sm font-bold text-highlighted">Technical Details</h3>
          <dl class="mt-4 space-y-3.5 text-xs">
            <div>
              <dt class="text-muted">Package / Slug</dt>
              <dd class="mt-0.5 font-mono text-highlighted">
                {{ app.slug }}
              </dd>
            </div>
            <div>
              <dt class="text-muted">Architecture</dt>
              <dd class="mt-0.5 font-mono text-highlighted">
                {{ primaryArchs }}
              </dd>
            </div>
            <div v-if="primaryDownload">
              <dt class="text-muted">Latest File Size</dt>
              <dd class="mt-0.5 font-mono text-highlighted">
                {{ primaryDownload.fileSizeLabel }}
              </dd>
            </div>
            <div v-if="app.githubSync?.enabled && app.githubSync.repo">
              <dt class="text-muted">GitHub Repository</dt>
              <dd class="mt-0.5 font-mono text-emerald-600 dark:text-emerald-400">
                {{ app.githubSync.owner }}/{{ app.githubSync.repo }}
              </dd>
            </div>
            <div v-if="app.deprecatedVersions?.length">
              <dt class="text-muted">Blocked Patterns</dt>
              <dd class="mt-1 flex flex-wrap gap-1">
                <UBadge
                  v-for="rule in app.deprecatedVersions"
                  :key="rule"
                  color="error"
                  variant="soft"
                  size="xs"
                >
                  v{{ rule }}
                </UBadge>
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
      description="Block exact versions or wildcard ranges (e.g. v1.x, v1.1.x). Matched builds are blocked in UI and at /api/download."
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
            Save Deprecation Rules
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
