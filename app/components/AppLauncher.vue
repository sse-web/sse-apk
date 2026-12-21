<script setup lang="ts">
const { launcherApps, directoryUrl } = useApkAuth();
</script>

<template>
  <UPopover :content="{ align: 'end', sideOffset: 8 }">
    <UButton
      icon="i-lucide-layout-grid"
      color="neutral"
      variant="ghost"
      size="sm"
      square
      aria-label="SSE Apps Launcher"
    />

    <template #content>
      <div class="w-72 p-3 space-y-2.5">
        <div class="flex items-center justify-between px-1">
          <span class="text-xs font-extrabold uppercase tracking-wider text-muted">
            SSE Ecosystem
          </span>
          <UButton
            :to="directoryUrl"
            target="_blank"
            variant="link"
            color="primary"
            size="xs"
            label="All Apps"
            trailing-icon="i-lucide-external-link"
          />
        </div>

        <div class="grid grid-cols-2 gap-1.5">
          <a
            v-for="item in launcherApps"
            :key="item.id"
            :href="item.href"
            target="_blank"
            rel="noopener noreferrer"
            class="flex items-center gap-2 rounded-xl border border-default bg-default/60 p-2 transition hover:border-primary/50 hover:bg-elevated"
          >
            <AppIconBadge
              :name="item.name"
              :accent="item.accent"
              :icon="item.icon"
              :icon-svg="item.iconSvg"
              size="sm"
            />
            <div class="min-w-0">
              <div class="truncate text-xs font-bold text-highlighted">
                {{ item.name }}
              </div>
              <div class="truncate text-[10px] text-muted">
                {{ item.badge }}
              </div>
            </div>
          </a>
        </div>
      </div>
    </template>
  </UPopover>
</template>
