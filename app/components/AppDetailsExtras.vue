<script setup lang="ts">
import type { ApkAppDTO } from "../../shared/types/apk";

const props = defineProps<{
  app: ApkAppDTO;
}>();

const lightboxIndex = ref<number | null>(null);

const screenshots = computed(() =>
  Array.isArray(props.app.screenshots) ? props.app.screenshots.filter(Boolean) : []
);

const latestAndroidBuild = computed(() => {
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

const effectiveWhatsNew = computed(() => {
  if (props.app.whatsNew?.trim()) return props.app.whatsNew.trim();
  const latest = (props.app.releases || []).find((r) => r.isLatest && !r.isDeprecated);
  if (latest) {
    const note = props.app.releaseNotes?.[latest.version] || latest.changelog;
    if (note?.trim()) return note.trim();
  }
  return "";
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
  <div class="space-y-5">
    <!-- App Photos / Screenshots Carousel -->
    <section
      v-if="screenshots.length > 0"
      class="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 sm:p-5"
    >
      <div class="flex items-center justify-between mb-3">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-images" class="w-4 h-4 text-emerald-500" />
          <h3 class="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            App Screenshots
          </h3>
        </div>
        <span class="text-xs text-zinc-500 dark:text-zinc-400">
          {{ screenshots.length }} photo{{ screenshots.length === 1 ? "" : "s" }} · Click to expand
        </span>
      </div>

      <div class="flex gap-3 overflow-x-auto pb-2 snap-x">
        <button
          v-for="(src, idx) in screenshots"
          :key="idx"
          type="button"
          class="group relative shrink-0 h-56 sm:h-64 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-950 snap-start focus:outline-none focus:ring-2 focus:ring-emerald-500"
          @click="lightboxIndex = idx"
        >
          <img
            :src="src"
            :alt="`${app.name} screenshot ${idx + 1}`"
            class="h-full w-auto max-w-[320px] object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            loading="lazy"
          />
        </button>
      </div>
    </section>

    <!-- What's New & Fixes -->
    <section
      v-if="effectiveWhatsNew"
      class="min-w-0 max-w-full overflow-hidden rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.06] p-4 sm:p-5"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-sparkles" class="w-4 h-4 text-emerald-500" />
          <h3 class="text-sm font-bold text-zinc-900 dark:text-zinc-100">
            What's New &amp; Fixes
          </h3>
          <UBadge
            v-if="app.recommended"
            color="primary"
            variant="subtle"
            size="xs"
          >
            Recommended
          </UBadge>
        </div>
        <span class="text-xs text-zinc-500 dark:text-zinc-400">
          Updated {{ formatDateLabel(app.updatedAt) }}
        </span>
      </div>
      <MarkdownViewer :content="effectiveWhatsNew" />
    </section>

    <!-- Play Store-Style App Info & Compatibility Specs -->
    <section
      class="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-4 sm:p-5"
    >
      <div class="flex items-center justify-between mb-3.5">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-info" class="w-4 h-4 text-emerald-500" />
          <h3 class="text-sm font-bold text-zinc-900 dark:text-zinc-100">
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

      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div class="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/60 dark:border-zinc-800/80 p-3">
          <div class="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Released On
          </div>
          <div class="mt-1 text-xs font-bold text-zinc-900 dark:text-zinc-100">
            {{ formatDateLabel(app.releasedAt || app.createdAt) }}
          </div>
        </div>

        <div class="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/60 dark:border-zinc-800/80 p-3">
          <div class="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Last Updated
          </div>
          <div class="mt-1 text-xs font-bold text-zinc-900 dark:text-zinc-100">
            {{ formatDateLabel(app.updatedAt) }}
          </div>
        </div>

        <div class="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/60 dark:border-zinc-800/80 p-3">
          <div class="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Min Android
          </div>
          <div class="mt-1 text-xs font-bold text-zinc-900 dark:text-zinc-100">
            {{ effectiveMinAndroid || "Cross-platform" }}
          </div>
        </div>

        <div class="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/60 dark:border-zinc-800/80 p-3">
          <div class="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Developer
          </div>
          <div class="mt-1 text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
            {{ app.developerName || "SSE World Labs" }}
          </div>
        </div>

        <div class="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/60 dark:border-zinc-800/80 p-3">
          <div class="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Content Rating
          </div>
          <div class="mt-1 text-xs font-bold text-zinc-900 dark:text-zinc-100">
            {{ app.contentRating || "Everyone" }}
          </div>
        </div>

        <div class="rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/60 dark:border-zinc-800/80 p-3">
          <div class="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Package ID
          </div>
          <div class="mt-1 text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 truncate">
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
