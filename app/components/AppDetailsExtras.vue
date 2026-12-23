<script setup lang="ts">
import type { ApkAppDTO, ReleaseBuildDTO } from "../../shared/types/apk";

const props = defineProps<{
  app: ApkAppDTO;
  latestRelease?: ReleaseBuildDTO | null;
}>();

const lightboxIndex = ref<number | null>(null);
const orgHref = computed(() => {
  const slug =
    props.app.organizationSlug ||
    (props.app.developerName || "sse-world-labs")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return `/org/${encodeURIComponent(slug)}`;
});

const screenshots = computed(() =>
  Array.isArray(props.app.screenshots) ? props.app.screenshots.filter(Boolean) : []
);

const latestAndroidBuild = computed(() => {
  if (props.latestRelease) return props.latestRelease;
  const androids = (props.app.releases || []).filter(
    (r) => !r.isDeprecated && r.platform === "android"
  );
  return androids.find((r) => r.isLatest) || androids[0] || null;
});

const effectiveMinAndroid = computed(
  () =>
    props.app.minAndroidVersion ||
    latestAndroidBuild.value?.minOsVersion ||
    (props.app.availablePlatforms.includes("android") ? "Android 8.0+" : null)
);

const latestReleaseObj = computed(() => {
  const active = [...(props.app.releases || [])]
    .filter((r) => !r.isDeprecated)
    .sort((a, b) => {
      const tA = Date.parse(a.createdAt || "") || 0;
      const tB = Date.parse(b.createdAt || "") || 0;
      if (tB !== tA) return tB - tA;
      return (a.isPrerelease ? 1 : 0) - (b.isPrerelease ? 1 : 0);
    });
  if (active[0]) return active[0];
  return props.latestRelease || null;
});

const effectiveWhatsNew = computed(() => {
  // Always prefer latest release notes dynamically, or fall back to app.whatsNew
  const latest = latestReleaseObj.value;
  if (latest) {
    const releaseNote =
      props.app.releaseNotes?.[latest.version] || latest.changelog || "";
    if (releaseNote.trim()) {
      return releaseNote
        .trim()
        .replace(/`[a-zA-Z0-9_./-]{28,}`/g, (m) => {
          const inner = m.slice(1, -1);
          return `\`${inner.split("/").pop() || inner}\``;
        });
    }
  }
  return props.app.whatsNew?.trim() || "";
});

function formatDateLabel(raw?: string | null): string {
  if (!raw) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(raw));
  } catch {
    return raw;
  }
}

function prevPhoto() {
  if (lightboxIndex.value === null || screenshots.value.length === 0) return;
  lightboxIndex.value =
    (lightboxIndex.value - 1 + screenshots.value.length) % screenshots.value.length;
}

function nextPhoto() {
  if (lightboxIndex.value === null || screenshots.value.length === 0) return;
  lightboxIndex.value = (lightboxIndex.value + 1) % screenshots.value.length;
}
</script>

<template>
  <div class="space-y-4 min-w-0 max-w-full">
    <!-- App Photos / Screenshots Carousel -->
    <section
      v-if="screenshots.length > 0"
      class="min-w-0 max-w-full overflow-hidden rounded-2xl border border-default bg-elevated p-4 sm:p-5"
    >
      <div class="flex items-center justify-between mb-3">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-images" class="size-4 text-emerald-500" />
          <h3 class="text-sm font-bold text-highlighted">
            App Screenshots
          </h3>
        </div>
        <span class="text-xs text-muted">
          {{ screenshots.length }} photo{{ screenshots.length === 1 ? "" : "s" }} · Tap to expand
        </span>
      </div>

      <div class="flex gap-3 overflow-x-auto pb-2 snap-x no-scrollbar">
        <button
          v-for="(src, idx) in screenshots"
          :key="idx"
          type="button"
          class="group relative shrink-0 h-56 sm:h-64 rounded-xl overflow-hidden border border-default bg-muted/40 snap-start focus:outline-none focus:ring-2 focus:ring-emerald-500"
          @click="lightboxIndex = idx"
        >
          <img
            :src="src"
            :alt="`${app.name} screenshot ${idx + 1}`"
            class="h-full w-auto max-w-[300px] object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            loading="lazy"
          />
        </button>
      </div>
    </section>

    <!-- What's New & Fixes (Auto-fetched from latest release) -->
    <section
      v-if="effectiveWhatsNew"
      class="min-w-0 max-w-full overflow-hidden rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.06] p-4 sm:p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-sparkles" class="size-4 text-emerald-500" />
          <h3 class="text-sm font-bold text-highlighted">
            What's New &amp; Fixes
          </h3>
          <UBadge
            v-if="latestReleaseObj?.version"
            color="primary"
            variant="subtle"
            size="xs"
            class="font-mono"
          >
            v{{ latestReleaseObj.version }}
          </UBadge>
        </div>
        <span class="text-xs text-muted">
          {{ formatDateLabel(latestReleaseObj?.createdAt || app.updatedAt) }}
        </span>
      </div>
      <MarkdownViewer :content="effectiveWhatsNew" />
    </section>

    <!-- About this App (Full Markdown Description) -->
    <section
      v-if="app.description"
      class="min-w-0 max-w-full overflow-hidden rounded-2xl border border-default bg-elevated p-4 sm:p-5"
    >
      <div class="flex items-center gap-2 mb-2.5">
        <UIcon name="i-lucide-file-text" class="size-4 text-emerald-500" />
        <h3 class="text-sm font-bold text-highlighted">
          About {{ app.name }}
        </h3>
      </div>
      <MarkdownViewer :content="app.description" />
    </section>

    <!-- Play Store-Style App Info & Compatibility Specs -->
    <section
      class="min-w-0 max-w-full overflow-hidden rounded-2xl border border-default bg-elevated p-4 sm:p-5"
    >
      <div class="flex items-center justify-between mb-3.5">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-info" class="size-4 text-emerald-500" />
          <h3 class="text-sm font-bold text-highlighted">
            App Info &amp; Compatibility
          </h3>
        </div>
        <div v-if="app.tags?.length" class="hidden sm:flex flex-wrap gap-1.5">
          <UBadge
            v-for="tag in app.tags"
            :key="tag"
            color="neutral"
            variant="subtle"
            size="xs"
          >
            #{{ tag }}
          </UBadge>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div class="rounded-xl bg-muted/50 border border-default/70 p-3">
          <div class="text-[11px] font-medium text-muted">Released On</div>
          <div class="mt-1 text-xs font-bold text-highlighted">
            {{ formatDateLabel(app.releasedAt || app.createdAt) }}
          </div>
        </div>

        <div class="rounded-xl bg-muted/50 border border-default/70 p-3">
          <div class="text-[11px] font-medium text-muted">Last Updated</div>
          <div class="mt-1 text-xs font-bold text-highlighted">
            {{ formatDateLabel(latestReleaseObj?.createdAt || app.updatedAt) }}
          </div>
        </div>

        <div class="rounded-xl bg-muted/50 border border-default/70 p-3">
          <div class="text-[11px] font-medium text-muted">Min Android</div>
          <div class="mt-1 text-xs font-bold text-highlighted">
            {{ effectiveMinAndroid || "Cross-platform" }}
          </div>
        </div>

        <div class="rounded-xl bg-muted/50 border border-default/70 p-3">
          <div class="text-[11px] font-medium text-muted">Developer</div>
          <div class="mt-1 text-xs font-bold text-highlighted truncate">
            <NuxtLink :to="orgHref" class="text-primary hover:underline">{{ app.developerName || "SSE World Labs" }}</NuxtLink>
          </div>
        </div>

        <div class="rounded-xl bg-muted/50 border border-default/70 p-3">
          <div class="text-[11px] font-medium text-muted">Content Rating</div>
          <div class="mt-1 text-xs font-bold text-highlighted">
            {{ app.contentRating || "Everyone" }}
          </div>
        </div>

        <div class="rounded-xl bg-muted/50 border border-default/70 p-3">
          <div class="text-[11px] font-medium text-muted">Package ID</div>
          <div class="mt-1 text-xs font-mono font-semibold text-highlighted truncate">
            {{ app.packageName || `sse.world.${app.slug}` }}
          </div>
        </div>
      </div>

      <div v-if="app.tags?.length" class="flex sm:hidden flex-wrap gap-1.5 mt-3">
        <UBadge
          v-for="tag in app.tags"
          :key="tag"
          color="neutral"
          variant="subtle"
          size="xs"
        >
          #{{ tag }}
        </UBadge>
      </div>
    </section>

    <!-- Full-screen Screenshot Lightbox -->
    <UModal
      :open="lightboxIndex !== null"
      @update:open="(v: boolean) => { if (!v) lightboxIndex = null; }"
    >
      <template #content>
        <div
          v-if="lightboxIndex !== null && screenshots[lightboxIndex]"
          class="p-4 bg-zinc-950 text-white rounded-2xl space-y-3"
        >
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold text-zinc-300">
              {{ app.name }} · Screenshot {{ lightboxIndex + 1 }} / {{ screenshots.length }}
            </span>
            <UButton
              icon="i-lucide-x"
              size="xs"
              color="neutral"
              variant="ghost"
              @click="lightboxIndex = null"
            />
          </div>
          <div class="relative flex items-center justify-center bg-black/50 rounded-xl overflow-hidden max-h-[75vh]">
            <img
              :src="screenshots[lightboxIndex]"
              :alt="`${app.name} screenshot`"
              class="max-h-[72vh] w-auto object-contain"
            />
          </div>
          <div v-if="screenshots.length > 1" class="flex items-center justify-between">
            <UButton
              icon="i-lucide-chevron-left"
              size="xs"
              color="neutral"
              variant="soft"
              @click="prevPhoto"
            >
              Previous
            </UButton>
            <UButton
              trailing-icon="i-lucide-chevron-right"
              size="xs"
              color="neutral"
              variant="soft"
              @click="nextPhoto"
            >
              Next
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
