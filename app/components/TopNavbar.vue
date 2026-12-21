<script setup lang="ts">
import { PLATFORM_MAP } from "../../shared/utils/platforms";

const route = useRoute();
const { user, detectedOs, osReady } = useApkAuth();

const navLinks = computed(() => [
  {
    label: "Store",
    to: "/",
    icon: "i-lucide-store",
    active: route.path === "/" || route.path.startsWith("/app/"),
  },
  {
    label: "My Downloads",
    to: "/downloads",
    icon: "i-lucide-download",
    active: route.path.startsWith("/downloads"),
  },
  ...(user.value?.isAdmin
    ? [
        {
          label: "Studio",
          to: "/studio",
          icon: "i-lucide-shield",
          active: route.path.startsWith("/studio"),
        },
      ]
    : []),
]);
</script>

<template>
  <header
    class="sticky top-0 z-40 border-b border-default bg-elevated/85 backdrop-blur-xl"
  >
    <div
      class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
    >
      <div class="flex items-center gap-3 sm:gap-5">
        <NuxtLink to="/" class="flex items-center gap-2.5">
          <span
            class="inline-flex size-9 items-center justify-center rounded-xl bg-primary text-white shadow-sm shadow-primary/30"
          >
            <UIcon name="i-lucide-package-check" class="size-5" />
          </span>
          <div class="leading-tight">
            <div class="flex items-center gap-1.5 text-sm font-black tracking-tight text-highlighted">
              <span>SSE APK</span>
              <UBadge color="primary" variant="subtle" size="xs" label="v2.3" />
            </div>
            <div class="hidden text-[10px] font-semibold text-muted sm:block">
              Multi-Platform Distribution
            </div>
          </div>
        </NuxtLink>

        <nav class="hidden items-center gap-1 md:flex">
          <UButton
            v-for="item in navLinks"
            :key="item.to"
            :to="item.to"
            :icon="item.icon"
            :label="item.label"
            size="sm"
            :color="item.active ? 'primary' : 'neutral'"
            :variant="item.active ? 'soft' : 'ghost'"
          />
        </nav>
      </div>

      <div class="flex items-center gap-2">
        <UBadge
          v-if="osReady"
          color="neutral"
          variant="subtle"
          size="md"
          class="hidden items-center gap-1.5 sm:inline-flex"
        >
          <PlatformIcon :platform="detectedOs" class="size-3.5 text-primary" />
          <span class="font-semibold">{{ PLATFORM_MAP[detectedOs].shortLabel }}</span>
        </UBadge>

        <UColorModeButton size="sm" />
        <AppLauncher />
        <UserAvatarMenu />
      </div>
    </div>

    <!-- Mobile Nav Strip -->
    <div
      class="flex items-center gap-1 overflow-x-auto border-t border-muted px-4 py-1.5 md:hidden"
    >
      <UButton
        v-for="item in navLinks"
        :key="item.to"
        :to="item.to"
        :icon="item.icon"
        :label="item.label"
        size="xs"
        :color="item.active ? 'primary' : 'neutral'"
        :variant="item.active ? 'soft' : 'ghost'"
      />
    </div>
  </header>
</template>
