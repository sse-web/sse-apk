<script setup lang="ts">
import type { ApkAppDTO, ReleaseBuildDTO } from "../../shared/types/apk";
import { PLATFORM_MAP, formatExtLabel } from "../../shared/utils/platforms";

const props = defineProps<{
  open: boolean;
  app: ApkAppDTO;
  releases: ReleaseBuildDTO[];
  buildDownloadUrl: (rel: ReleaseBuildDTO) => string;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "select-qr": [rel: ReleaseBuildDTO];
}>();

const versionLabel = computed(() => props.releases[0]?.version || "");
</script>

<template>
  <UModal
    :open="open"
    @update:open="(v: boolean) => emit('update:open', v)"
  >
    <template #content>
      <div class="p-5 bg-elevated rounded-2xl space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <AppIconBadge
              :name="app.name"
              :icon="app.icon"
              :icon-svg="app.iconSvg"
              :accent="app.accent"
              size="md"
            />
            <div class="min-w-0">
              <h3 class="text-base font-extrabold text-highlighted truncate">
                Choose Download Variant
              </h3>
              <p class="text-xs text-muted mt-0.5">
                {{ app.name }} · v{{ versionLabel }} ({{ releases.length }} builds available)
              </p>
            </div>
          </div>
          <UButton
            icon="i-lucide-x"
            size="xs"
            color="neutral"
            variant="ghost"
            @click="emit('update:open', false)"
          />
        </div>

        <div class="space-y-2.5 max-h-[60vh] overflow-y-auto pr-0.5">
          <div
            v-for="rel in releases"
            :key="rel.id"
            class="flex items-center justify-between gap-3 rounded-xl border border-default bg-muted/40 p-3.5 transition hover:border-primary/50"
          >
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <UBadge
                  :color="rel.edition === 'Full' ? 'primary' : rel.edition === 'Lite' ? 'info' : 'neutral'"
                  variant="soft"
                  size="xs"
                >
                  {{ rel.edition || "Standard" }}
                </UBadge>
                <span class="text-xs font-bold text-highlighted truncate">
                  {{ formatExtLabel(rel.fileFormat) }}
                </span>
                <span class="text-[11px] font-mono text-muted">
                  {{ rel.arch }}
                </span>
              </div>
              <div class="truncate font-mono text-[11px] text-muted">
                {{ rel.fileName }}
              </div>
              <div class="flex items-center gap-2 text-[11px] text-muted">
                <span>{{ PLATFORM_MAP[rel.platform]?.label || rel.platform }}</span>
                <span>·</span>
                <span>{{ rel.fileSize }}</span>
              </div>
            </div>

            <div class="flex items-center gap-1.5 shrink-0">
              <UButton
                icon="i-lucide-qr-code"
                size="xs"
                color="neutral"
                variant="outline"
                aria-label="QR Code"
                @click="emit('select-qr', rel)"
              />
              <a
                :href="buildDownloadUrl(rel)"
                class="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-600"
                @click="emit('update:open', false)"
              >
                <UIcon name="i-lucide-download" class="size-3.5" />
                <span>Download</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
