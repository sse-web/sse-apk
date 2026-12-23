<script setup lang="ts">
import type { ReleaseBuildDTO } from "../../../../shared/types/apk";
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

type DetailTab = "details" | "download" | "older";
const { detectedOs } = useApkAuth();
const activeTab = ref<DetailTab>("details");
const downloadPickerOpen = ref(false);

const canManageApp = computed(() =>
  Boolean(
    user.value &&
      app.value &&
      (user.value.isAdmin ||
        (app.value.ownerUserId && app.value.ownerUserId === user.value.sub))
  )
);

const orgHref = computed(() => {
  if (!app.value) return "/";
  const slug =
    app.value.organizationSlug ||
    (app.value.developerName || "sse-world-labs")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return `/org/${encodeURIComponent(slug)}`;
});

const platformAccordionItems = computed(() => {
  if (!latestGroup.value) return [];
  const byPlat = new Map<string, ReleaseBuildDTO[]>();
  for (const rel of latestGroup.value.releases) {
    const key = rel.platform || "other";
    if (!byPlat.has(key)) byPlat.set(key, []);
    byPlat.get(key)!.push(rel);
  }

  const currentOs = detectedOs.value || "android";
  const baseOrder = ["android", "windows", "macos", "linux", "ios", "other"];
  const sortedKeys = Array.from(byPlat.keys()).sort((a, b) => {
    if (a === currentOs && b !== currentOs) return -1;
    if (b === currentOs && a !== currentOs) return 1;
    return baseOrder.indexOf(a) - baseOrder.indexOf(b);
  });

  return sortedKeys.map((plat) => {
    const list = byPlat.get(plat) || [];
    const meta = PLATFORM_MAP[plat as keyof typeof PLATFORM_MAP];
    return {
      value: plat,
      platform: plat as ReleaseBuildDTO["platform"],
      label: meta?.label || plat,
      isCurrentOs: plat === currentOs,
      releases: list,
    };
  });
});

const openPlatformAccordions = ref<string[]>([]);
watch(
  [platformAccordionItems, detectedOs],
  ([items]) => {
    if (items.length > 0 && openPlatformAccordions.value.length === 0) {
      openPlatformAccordions.value = [items[0].value];
    }
  },
  { immediate: true }
);

// All active builds belonging to the latest version (e.g. Full + Lite APKs)
const latestVariantBuilds = computed<ReleaseBuildDTO[]>(() => {
  if (!app.value) return [];
  const active = app.value.releases.filter((r) => !r.isDeprecated);
  if (active.length === 0) return [];
  const latestVer =
    latestGroup.value?.version ||
    primaryDownload.value?.version ||
    active[0]?.version;
  const sameVer = active.filter((r) => r.version === latestVer);
  return sameVer.length > 0 ? sameVer : primaryDownload.value ? [primaryDownload.value] : [];
});

function handlePrimaryDownloadClick() {
  if (latestVariantBuilds.value.length > 1) {
    downloadPickerOpen.value = true;
    return;
  }
  const target = latestVariantBuilds.value[0] || primaryDownload.value;
  if (target && import.meta.client) {
    window.location.href = buildDownloadUrl(target);
  }
}

const primaryArchs = computed(() => {
  if (!app.value) return "universal";
  const set = new Set(
    app.value.releases.filter((r) => !r.isDeprecated).map((r) => r.arch)
  );
  return Array.from(set).join(", ") || "universal";
});

const detailTabs = computed(() => [
  {
    id: "details" as DetailTab,
    label: "Details",
    shortLabel: "Details",
    icon: "i-lucide-layout-grid",
    badge: null as string | null,
  },
  {
    id: "download" as DetailTab,
    label: "Download",
    shortLabel: "Download",
    icon: "i-lucide-download",
    badge: latestGroup.value
      ? `v${latestGroup.value.version}`
      : primaryDownload.value
        ? `v${primaryDownload.value.version}`
        : null,
  },
  {
    id: "older" as DetailTab,
    label: "Older Versions",
    shortLabel: "Versions",
    icon: "i-lucide-history",
    badge: olderGroups.value.length > 0 ? String(olderGroups.value.length) : null,
  },
]);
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
    <UButton to="/" color="primary" class="mt-5" icon="i-lucide-arrow-left">
      Back to Store
    </UButton>
  </div>

  <!-- ======================================================================
       NATIVE PLAY STORE BENTO DETAIL (Details | Download | Older Versions)
       ====================================================================== -->
  <div v-else class="space-y-5 min-w-0 max-w-full">
    <!-- Breadcrumb + Admin Actions -->
    <div class="flex flex-wrap items-center justify-between gap-2">
      <nav class="flex items-center gap-1.5 text-xs text-muted">
        <NuxtLink to="/" class="hover:text-highlighted transition-colors">Store</NuxtLink>
        <UIcon name="i-lucide-chevron-right" class="size-3.5 opacity-60" />
        <span>{{ app.category || "Apps" }}</span>
        <UIcon name="i-lucide-chevron-right" class="size-3.5 opacity-60" />
        <span class="font-medium text-highlighted">{{ app.name }}</span>
      </nav>

      <div v-if="canManageApp" class="flex flex-wrap items-center gap-1.5">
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
      <div class="space-y-5 lg:col-span-8 min-w-0 max-w-full">
        <!-- App Identity Header -->
        <div class="flex items-start gap-4">
          <AppIconBadge
            :name="app.name"
            :icon="app.icon"
            :icon-svg="app.iconSvg"
            :accent="app.accent"
            size="xl"
          />
          <div class="min-w-0 flex-1 pt-0.5">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="truncate text-2xl font-bold tracking-tight text-highlighted sm:text-3xl">
                {{ app.name }}
              </h1>
              <UBadge
                v-if="app.recommended"
                color="primary"
                variant="subtle"
                size="xs"
              >
                Recommended
              </UBadge>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
              <span class="font-semibold text-emerald-600 dark:text-emerald-400">
                <NuxtLink :to="orgHref" class="hover:underline">{{ app.developerName || "SSE World Labs" }}</NuxtLink>
              </span>
              <span>·</span>
              <span class="font-medium text-default">{{ app.category || "SSE App" }}</span>
              <span v-if="app.githubSync?.enabled">·</span>
              <span
                v-if="app.githubSync?.enabled"
                class="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium"
              >
                <UIcon name="i-lucide-badge-check" class="size-3.5" />
                Verified
              </span>
            </div>
            <p
              v-if="app.tagline"
              class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted sm:text-sm"
            >
              {{ app.tagline }}
            </p>
          </div>
        </div>

        <!-- Primary Download CTA (Opens Variant Picker Modal when multiple builds exist!) -->
        <div class="flex items-center gap-2">
          <button
            v-if="primaryDownload"
            type="button"
            class="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-500/20 transition-colors hover:bg-emerald-600"
            @click="handlePrimaryDownloadClick"
          >
            <span class="truncate">
              Download v{{ primaryDownload.version }}
              <template v-if="latestVariantBuilds.length > 1">
                ({{ latestVariantBuilds.length }} builds)
              </template>
              <template v-else>
                ({{ formatExtLabel(primaryDownload.fileFormat) }})
              </template>
            </span>
            <UIcon
              :name="latestVariantBuilds.length > 1 ? 'i-lucide-chevron-down' : 'i-lucide-download'"
              class="size-4 shrink-0"
            />
          </button>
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
            class="flex size-11.5 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-elevated text-highlighted ring-1 ring-default transition-colors hover:bg-muted"
            @click="qrRelease = primaryDownload"
          >
            <UIcon name="i-lucide-qr-code" class="size-5" />
          </button>
          <button
            type="button"
            aria-label="Share"
            class="flex size-11.5 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-elevated text-highlighted ring-1 ring-default transition-colors hover:bg-muted"
            @click="handleShare"
          >
            <UIcon name="i-lucide-share-2" class="size-5" />
          </button>
        </div>

        <!-- 4-Column Horizontal Stats Strip -->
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
            v-if="app.githubUrl"
            :href="app.githubUrl"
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

        <!-- ================================================================
             PLAY STORE SEGMENTED TAB BAR: Details | Download | Older Versions
             ================================================================ -->
        <div
          class="sticky top-16 z-20 rounded-2xl bg-elevated/95 p-1.5 backdrop-blur-md ring-1 ring-default shadow-xs"
        >
          <div class="grid grid-cols-3 gap-1">
            <button
              v-for="tab in detailTabs"
              :key="tab.id"
              type="button"
              class="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-bold transition-all"
              :class="
                activeTab === tab.id
                  ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25'
                  : 'text-muted hover:bg-muted/70 hover:text-highlighted'
              "
              @click="activeTab = tab.id"
            >
              <UIcon :name="tab.icon" class="size-3.5 shrink-0" />
              <span class="sm:hidden whitespace-nowrap">{{ tab.shortLabel }}</span>
              <span class="hidden sm:inline whitespace-nowrap">{{ tab.label }}</span>
              <span
                v-if="tab.badge"
                class="hidden sm:inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-mono leading-none"
                :class="
                  activeTab === tab.id
                    ? 'bg-white/20 text-white'
                    : 'bg-muted text-muted'
                "
              >
                {{ tab.badge }}
              </span>
            </button>
          </div>
        </div>

        <!-- ==================== TAB 1: DETAILS ==================== -->
        <div v-if="activeTab === 'details'" class="space-y-4">
          <AppDetailsExtras :app="app" :latest-release="primaryDownload" />
        </div>

        <!-- ==================== TAB 2: DOWNLOAD ==================== -->
        <div v-else-if="activeTab === 'download'" class="space-y-4">
          <!-- Edition & Platform Filters -->
          <div
            v-if="availableEditions.length > 1 || availablePlatforms.length > 1"
            class="flex flex-wrap items-center gap-2"
          >
            <button
              v-if="availableEditions.length > 1"
              type="button"
              class="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
              :class="
                selectedEdition === 'all'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-elevated text-muted ring-1 ring-default hover:text-highlighted'
              "
              @click="selectedEdition = 'all'"
            >
              All Editions
            </button>
            <button
              v-for="ed in availableEditions"
              v-show="availableEditions.length > 1"
              :key="ed"
              type="button"
              class="cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
              :class="
                selectedEdition === ed
                  ? 'bg-emerald-500 text-white'
                  : 'bg-elevated text-muted ring-1 ring-default hover:text-highlighted'
              "
              @click="selectedEdition = ed"
            >
              {{ ed }}
            </button>
          </div>

          <!-- Latest Release Card -->
          <div
            v-if="latestGroup"
            class="rounded-2xl bg-elevated p-5 ring-1 ring-default space-y-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="font-mono text-lg font-extrabold text-highlighted">
                  v{{ latestGroup.version }}
                </span>
                <UBadge color="primary" variant="soft" size="xs">
                  Latest Stable
                </UBadge>
              </div>
              <span class="text-xs text-muted">
                {{ formatDate(latestGroup.createdAt) }}
              </span>
            </div>

            <!-- Platform-Grouped Downloads Accordion (Auto-detects current OS & places it first) -->
            <UAccordion
              v-model="openPlatformAccordions"
              type="multiple"
              :items="platformAccordionItems"
              :ui="{
                item: 'rounded-xl bg-muted/35 ring-1 ring-default/80 px-3.5 mb-2.5 border-0',
                trigger: 'py-3 text-sm font-bold text-highlighted',
                body: 'pb-3.5',
              }"
            >
              <template #default="{ item }">
                <div class="flex w-full min-w-0 items-center justify-between gap-2 pr-2">
                  <div class="flex min-w-0 items-center gap-2">
                    <PlatformIcon :platform="item.platform" class="size-4 shrink-0 text-primary" />
                    <span class="truncate font-bold text-highlighted">
                      {{ item.label }}
                    </span>
                    <UBadge
                      v-if="item.isCurrentOs"
                      color="primary"
                      variant="subtle"
                      size="xs"
                      class="shrink-0"
                    >
                      Your Device
                    </UBadge>
                  </div>
                  <span class="shrink-0 font-mono text-[11px] font-normal text-muted">
                    {{ item.releases.length }} {{ item.releases.length === 1 ? "file" : "files" }}
                  </span>
                </div>
              </template>

              <template #content="{ item }">
                <div class="space-y-2.5 pt-2 border-t border-default/60">
                  <div
                    v-for="rel in item.releases"
                    :key="rel.id"
                    class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-elevated p-3 ring-1 ring-default/70"
                  >
                    <div class="min-w-0 flex-1 space-y-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <UBadge
                          :color="rel.edition === 'Full' ? 'primary' : rel.edition === 'Lite' ? 'info' : 'neutral'"
                          variant="subtle"
                          size="xs"
                        >
                          {{ rel.edition || "Standard" }}
                        </UBadge>
                        <span class="truncate font-mono text-xs font-bold text-highlighted">
                          {{ rel.fileName }}
                        </span>
                      </div>
                      <div class="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                        <span>{{ rel.fileSize }}</span>
                        <span>·</span>
                        <span class="font-mono">{{ rel.arch }}</span>
                        <span>·</span>
                        <span>{{ rel.downloadCount }} downloads</span>
                      </div>
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0">
                      <UButton
                        icon="i-lucide-qr-code"
                        size="xs"
                        color="neutral"
                        variant="outline"
                        @click="qrRelease = rel"
                      />
                      <UButton
                        :to="buildDownloadUrl(rel)"
                        external
                        size="xs"
                        color="primary"
                        icon="i-lucide-download"
                      >
                        Download
                      </UButton>
                    </div>
                  </div>
                </div>
              </template>
            </UAccordion>

            <!-- Checksum Verifiers -->
            <div
              v-if="latestGroup.releases.some((r) => r.sha256)"
              class="space-y-2 pt-2 border-t border-default/60"
            >
              <ChecksumVerifier
                v-for="rel in latestGroup.releases.filter((r) => r.sha256)"
                :key="`chk-${rel.id}`"
                :file-name="rel.fileName"
                :sha256="rel.sha256!"
              />
            </div>
          </div>

          <div
            v-else
            class="rounded-2xl bg-elevated p-8 text-center ring-1 ring-default"
          >
            <UIcon name="i-lucide-package-open" class="mx-auto size-8 text-muted" />
            <p class="mt-2 text-sm font-semibold text-highlighted">
              No active builds match your filter
            </p>
            <UButton
              class="mt-3"
              size="xs"
              color="primary"
              variant="soft"
              @click="selectedEdition = 'all'; selectedPlatform = 'all'"
            >
              Reset Filters
            </UButton>
          </div>
        </div>

        <!-- ==================== TAB 3: OLDER VERSIONS ==================== -->
        <div v-else class="space-y-4">
          <!-- Channel Filter + Search -->
          <div class="space-y-2.5">
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-4">
              <button
                v-for="tab in channelTabs"
                :key="tab.id"
                type="button"
                class="shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors"
                :class="
                  channelFilter === tab.id
                    ? 'bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/40 dark:text-emerald-400'
                    : 'bg-elevated text-muted ring-1 ring-default hover:text-highlighted'
                "
                @click="channelFilter = tab.id"
              >
                {{ tab.label }}
                <span class="ml-1 font-mono opacity-75">{{ tab.count }}</span>
              </button>
            </div>

            <div class="flex items-center gap-2">
              <UInput
                v-model="releaseSearch"
                icon="i-lucide-search"
                placeholder="Search versions or filenames..."
                size="sm"
                class="flex-1"
              />
              <UButton
                v-if="olderGroups.length > 0"
                size="xs"
                color="neutral"
                variant="outline"
                @click="openAccordionValues.length > 0 ? collapseAllOlder() : expandAllOlder()"
              >
                {{ openAccordionValues.length > 0 ? "Collapse All" : "Expand All" }}
              </UButton>
            </div>
          </div>

          <!-- Accordion List -->
          <div v-if="olderGroups.length > 0" class="space-y-2.5">
            <UAccordion
              v-model="openAccordionValues"
              type="multiple"
              :items="olderAccordionItems"
              :ui="{
                item: 'rounded-2xl bg-elevated ring-1 ring-default px-4 mb-2.5 border-0',
                trigger: 'py-3.5 text-sm font-bold text-highlighted',
                body: 'pb-4',
              }"
            >
              <template #default="{ item }">
                <div class="flex w-full min-w-0 items-center justify-between gap-2 pr-2">
                  <div class="flex min-w-0 items-center gap-2">
                    <span class="truncate font-mono font-extrabold text-highlighted">
                      v{{ item.group.version }}
                    </span>
                    <UBadge
                      v-if="item.group.isDeprecated"
                      color="error"
                      variant="soft"
                      size="xs"
                      class="shrink-0"
                    >
                      Deprecated
                    </UBadge>
                    <UBadge
                      v-else-if="item.group.isPrerelease"
                      color="warning"
                      variant="soft"
                      size="xs"
                      class="shrink-0"
                    >
                      Pre-release
                    </UBadge>
                    <UBadge v-else color="neutral" variant="soft" size="xs" class="shrink-0">
                      Stable
                    </UBadge>
                  </div>
                  <span class="shrink-0 text-[11px] font-normal text-muted">
                    {{ formatDate(item.group.createdAt) }}
                  </span>
                </div>
              </template>

              <template #content="{ item }">
                <div class="space-y-3 pt-2 border-t border-default/60">
                  <div
                    v-if="item.group.isDeprecated"
                    class="flex items-center gap-2 rounded-xl bg-error/10 px-3 py-2 text-xs font-semibold text-error"
                  >
                    <UIcon name="i-lucide-lock" class="size-4 shrink-0" />
                    <span>
                      {{
                        item.group.releases.find((r) => r.deprecationReason)
                          ?.deprecationReason || "Deprecated version — downloads disabled."
                      }}
                    </span>
                  </div>

                  <MarkdownViewer
                    v-if="item.group.changelog"
                    :content="item.group.changelog"
                  />

                  <div class="space-y-2">
                    <div
                      v-for="rel in item.group.releases"
                      :key="rel.id"
                      class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 p-3"
                    >
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5">
                          <UBadge color="neutral" variant="subtle" size="xs">
                            {{ rel.edition || "Standard" }}
                          </UBadge>
                          <span
                            class="truncate font-mono text-xs font-semibold"
                            :class="rel.isDeprecated ? 'line-through text-muted' : 'text-highlighted'"
                          >
                            {{ rel.fileName }}
                          </span>
                        </div>
                        <div class="mt-0.5 text-[11px] text-muted">
                          {{ rel.fileSize }} · {{ rel.arch }} · {{ formatDate(rel.createdAt) }}
                        </div>
                      </div>

                      <UBadge
                        v-if="rel.isDeprecated"
                        color="error"
                        variant="soft"
                        size="xs"
                      >
                        Blocked
                      </UBadge>
                      <div v-else class="flex items-center gap-1.5">
                        <UButton
                          icon="i-lucide-qr-code"
                          size="xs"
                          color="neutral"
                          variant="outline"
                          @click="qrRelease = rel"
                        />
                        <a
                          :href="buildDownloadUrl(rel)"
                          class="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors"
                        >
                          <UIcon name="i-lucide-download" class="size-3.5" />
                          <span>Download</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </UAccordion>
          </div>

          <div
            v-else
            class="rounded-2xl bg-elevated p-8 text-center ring-1 ring-default"
          >
            <UIcon name="i-lucide-history" class="mx-auto size-8 text-muted" />
            <p class="mt-2 text-sm font-semibold text-highlighted">
              No older versions found
            </p>
          </div>
        </div>
      </div>

      <!-- RIGHT SIDEBAR (4 cols on desktop) -->
      <aside class="hidden lg:block lg:col-span-4 space-y-4 sticky top-20">
        <div class="rounded-2xl bg-elevated p-5 ring-1 ring-default space-y-3">
          <h2 class="text-xs font-extrabold uppercase tracking-wider text-muted">
            Quick Summary
          </h2>
          <dl class="divide-y divide-default/60 text-xs">
            <div class="flex justify-between py-2">
              <dt class="text-muted">Latest Version</dt>
              <dd class="font-mono font-bold text-highlighted">
                {{ primaryDownload ? `v${primaryDownload.version}` : "—" }}
              </dd>
            </div>
            <div class="flex justify-between py-2">
              <dt class="text-muted">Min Android</dt>
              <dd class="font-semibold text-highlighted">
                {{ app.minAndroidVersion || "Android 8.0+" }}
              </dd>
            </div>
            <div class="flex justify-between py-2">
              <dt class="text-muted">Architectures</dt>
              <dd class="font-mono text-highlighted">{{ primaryArchs }}</dd>
            </div>
            <div class="flex justify-between py-2">
              <dt class="text-muted">Developer</dt>
              <dd class="font-semibold text-highlighted">
                <NuxtLink :to="orgHref" class="hover:underline">{{ app.developerName || "SSE World Labs" }}</NuxtLink>
              </dd>
            </div>
            <div class="flex justify-between py-2">
              <dt class="text-muted">Updated</dt>
              <dd class="text-highlighted">
                {{ formatDate(latestGroup?.createdAt || app.updatedAt) }}
              </dd>
            </div>
          </dl>

          <div v-if="app.websiteUrl || app.githubUrl" class="flex gap-2 pt-2">
            <UButton
              v-if="app.websiteUrl"
              :to="app.websiteUrl"
              target="_blank"
              size="xs"
              color="neutral"
              variant="soft"
              icon="i-lucide-globe"
              class="flex-1 justify-center"
            >
              Website
            </UButton>
            <UButton
              v-if="app.githubUrl"
              :to="app.githubUrl"
              target="_blank"
              size="xs"
              color="neutral"
              variant="soft"
              icon="i-lucide-github"
              class="flex-1 justify-center"
            >
              GitHub
            </UButton>
          </div>
        </div>
      </aside>
    </div>

    <!-- Multi-Variant Download Picker Modal (e.g. Full vs Lite APK) -->
    <DownloadPickerModal
      v-model:open="downloadPickerOpen"
      :app="app"
      :releases="latestVariantBuilds"
      :build-download-url="buildDownloadUrl"
      @select-qr="
        (rel) => {
          downloadPickerOpen = false;
          qrRelease = rel;
        }
      "
    />

    <!-- QR Download Modal -->
    <QrDownloadModal
      v-model:open="qrOpen"
      :app-name="app.name"
      :release="qrRelease"
      :download-path="qrRelease ? buildDownloadUrl(qrRelease) : ''"
    />

    <!-- Admin Deprecation Rules Modal -->
    <UModal v-model:open="deprecateModalOpen">
      <template #content>
        <div class="p-5 bg-elevated rounded-2xl space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="text-base font-extrabold text-highlighted">
              Manage Deprecated Versions
            </h3>
            <UButton
              icon="i-lucide-x"
              size="xs"
              color="neutral"
              variant="ghost"
              @click="deprecateModalOpen = false"
            />
          </div>
          <DeprecationRulePicker
            v-model="draftDeprecatedRules"
            :versions="allKnownVersions"
          />
          <div class="flex justify-end gap-2 pt-2">
            <UButton
              color="neutral"
              variant="outline"
              @click="deprecateModalOpen = false"
            >
              Cancel
            </UButton>
            <UButton
              color="primary"
              :loading="savingDeprecated"
              @click="saveDeprecatedRules"
            >
              Save Rules
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
