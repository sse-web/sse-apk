<script setup lang="ts">
const route = useRoute();
const { user } = useApkAuth();
const { isLinear } = useUiTheme();

const isStoreActive = computed(
  () =>
    route.path === "/" ||
    route.path === "/bento" ||
    route.path === "/linear" ||
    route.path === "/expressive" ||
    route.path.startsWith("/app/")
);

const navLinks = computed(() => {
  const items = [
    {
      label: "Store",
      to: "/",
      icon: "i-lucide-store",
      active: isStoreActive.value,
    },
    {
      label: "Downloads",
      to: "/downloads",
      icon: "i-lucide-download",
      active: route.path.startsWith("/downloads"),
    },
  ];
  if (user.value?.isAdmin) {
    items.push({
      label: "Studio",
      to: "/studio",
      icon: "i-lucide-shield",
      active: route.path.startsWith("/studio") || route.path === "/app/add",
    });
  }
  return items;
});
</script>

<template>
  <!-- LINEAR HEADER: Razor-thin 1px hairline developer bar -->
  <header
    v-if="isLinear"
    class="sticky top-0 z-40 h-14 border-b border-default bg-default/85 backdrop-blur-xl"
  >
    <div class="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
      <div class="flex items-center gap-3 min-w-0">
        <NuxtLink to="/" class="flex items-center gap-2 shrink-0">
          <div class="flex size-7 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
            <UIcon name="i-lucide-package-check" class="size-4" />
          </div>
          <span class="text-sm font-semibold tracking-tight text-highlighted">SSE Store</span>
        </NuxtLink>

        <span class="hidden sm:inline text-muted/40">/</span>

        <nav class="hidden sm:flex items-center gap-1">
          <NuxtLink
            v-for="item in navLinks"
            :key="item.to"
            :to="item.to"
            class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
            :class="
              item.active
                ? 'bg-muted text-highlighted'
                : 'text-muted hover:text-highlighted'
            "
          >
            {{ item.label }}
          </NuxtLink>
        </nav>

        <span class="hidden md:inline-flex items-center gap-1.5 rounded-full border border-default px-2 py-0.5 font-mono text-[10px] text-muted">
          <span class="size-1.5 rounded-full bg-emerald-500" />
          v3.0.0
        </span>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <UiThemeSwitcher />
        <UColorModeButton size="sm" />
        <AppLauncher />
        <UserAvatarMenu />
      </div>
    </div>
  </header>

  <!-- BENTO HEADER: Single airy native App Store bar (zero double-row clutter) -->
  <header
    v-else
    class="sticky top-0 z-40 h-15 border-b border-default/70 bg-default/85 backdrop-blur-xl"
  >
    <div class="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
      <NuxtLink to="/" class="flex items-center gap-2.5 shrink-0">
        <div
          class="flex size-8.5 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm shadow-emerald-500/25"
        >
          <UIcon name="i-lucide-package-check" class="size-4.5" />
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[15px] font-bold tracking-tight text-highlighted">SSE Store</span>
          <span class="hidden sm:inline-flex rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
            v3.0.0
          </span>
        </div>
      </NuxtLink>

      <!-- Centered Desktop Pill Navigation -->
      <nav
        class="hidden sm:flex items-center gap-1 rounded-full bg-muted/80 p-1 ring-1 ring-inset ring-default"
      >
        <NuxtLink
          v-for="item in navLinks"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition-all"
          :class="
            item.active
              ? 'bg-elevated text-highlighted shadow-xs'
              : 'text-muted hover:text-highlighted'
          "
        >
          <UIcon :name="item.icon" class="size-3.5" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </nav>

      <div class="flex items-center gap-1 shrink-0">
        <UiThemeSwitcher />
        <UColorModeButton size="sm" />
        <AppLauncher />
        <UserAvatarMenu />
      </div>
    </div>
  </header>
</template>
