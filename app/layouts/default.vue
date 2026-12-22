<script setup lang="ts">
const route = useRoute();
const { user, initClient } = useApkAuth();
const { uiTheme, isBento, isLinear, isExpressive, themes, setUiTheme } = useUiTheme();

useHead({
  htmlAttrs: {
    "data-ui-theme": uiTheme,
  },
});

onMounted(() => {
  initClient();
});

const isStoreActive = computed(
  () =>
    route.path === "/" ||
    route.path === "/bento" ||
    route.path === "/linear" ||
    route.path === "/expressive" ||
    route.path.startsWith("/app/")
);

const navItems = computed(() => {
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
  <!-- ======================================================================
       THEME 3: EXPRESSIVE — Left Sidebar (Desktop) + Floating Glass Dock (Mobile)
       ====================================================================== -->
  <div
    v-if="isExpressive"
    class="min-h-screen flex bg-default text-default overflow-x-clip"
  >
    <!-- Desktop Left Sidebar -->
    <aside
      class="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-default bg-elevated/70 backdrop-blur-xl"
    >
      <div class="flex h-16 items-center gap-2.5 px-5 border-b border-default/60">
        <NuxtLink to="/expressive" class="flex items-center gap-2.5 group">
          <div
            class="flex size-9 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-indigo-500 to-emerald-500 text-white shadow-md shadow-indigo-500/20"
          >
            <UIcon name="i-lucide-package-check" class="size-5" />
          </div>
          <div>
            <div class="text-sm font-bold tracking-tight leading-none">SSE Store</div>
            <div class="text-[11px] text-muted mt-0.5 font-mono">v3.0.0</div>
          </div>
        </NuxtLink>
      </div>

      <nav class="flex-1 space-y-1 p-3 overflow-y-auto">
        <div class="px-3 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
          Navigation
        </div>
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all"
          :class="
            item.active
              ? 'bg-violet-500/12 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300 shadow-xs'
              : 'text-muted hover:bg-muted/70 hover:text-highlighted'
          "
        >
          <UIcon :name="item.icon" class="size-4.5" />
          <span>{{ item.label }}</span>
        </NuxtLink>

        <div class="px-3 pb-1.5 pt-6 text-[10px] font-semibold uppercase tracking-wider text-muted">
          UI Experience
        </div>
        <div class="space-y-1">
          <button
            v-for="t in themes"
            :key="t.id"
            type="button"
            class="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors"
            :class="
              uiTheme === t.id
                ? 'bg-muted text-highlighted ring-1 ring-inset ring-accented'
                : 'text-muted hover:bg-muted/60 hover:text-highlighted'
            "
            @click="setUiTheme(t.id)"
          >
            <span class="flex items-center gap-2">
              <UIcon :name="t.icon" class="size-3.5" />
              {{ t.shortName }}
            </span>
            <span class="font-mono text-[10px] opacity-60">{{ t.route }}</span>
          </button>
        </div>
      </nav>

      <div class="border-t border-default/60 p-3 flex items-center justify-between gap-2">
        <UserAvatarMenu />
        <div class="flex items-center gap-1">
          <UColorModeButton size="sm" />
          <AppLauncher />
        </div>
      </div>
    </aside>

    <!-- Expressive Main Column -->
    <div class="flex min-w-0 flex-1 flex-col">
      <!-- Mobile Single-Row Top Bar -->
      <header
        class="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-default/70 bg-default/80 px-4 backdrop-blur-xl lg:hidden"
      >
        <NuxtLink to="/expressive" class="flex items-center gap-2">
          <div
            class="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-emerald-500 text-white"
          >
            <UIcon name="i-lucide-package-check" class="size-4.5" />
          </div>
          <span class="text-sm font-bold tracking-tight">SSE Store</span>
        </NuxtLink>
        <div class="flex items-center gap-1">
          <UiThemeSwitcher compact />
          <UColorModeButton size="sm" />
          <AppLauncher />
          <UserAvatarMenu />
        </div>
      </header>

      <main class="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
        <slot />
      </main>

      <!-- Mobile Floating Glassmorphic Dock -->
      <nav
        aria-label="Mobile Navigation"
        class="expressive-dock fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full p-1.5 lg:hidden"
      >
        <NuxtLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all"
          :class="
            item.active
              ? 'bg-violet-600 text-white shadow-md shadow-violet-600/30 dark:bg-violet-500'
              : 'text-muted hover:text-highlighted'
          "
        >
          <UIcon :name="item.icon" class="size-4" />
          <span>{{ item.label }}</span>
        </NuxtLink>
      </nav>
    </div>
  </div>

  <!-- ======================================================================
       THEME 1 (BENTO) & THEME 2 (LINEAR) — Top Bar + Clean Mobile Tab Bar
       ====================================================================== -->
  <div
    v-else
    class="min-h-screen flex flex-col bg-default text-default overflow-x-clip"
    :class="isLinear ? 'linear-spotlight' : ''"
  >
    <TopNavbar />

    <main
      class="mx-auto w-full min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pb-12 sm:pt-7 lg:px-8"
      :class="isLinear ? 'max-w-6xl' : 'max-w-6xl'"
    >
      <slot />
    </main>

    <!-- Desktop Footer -->
    <footer
      class="hidden sm:block border-t border-default"
      :class="isLinear ? 'bg-default' : 'bg-elevated/50'"
    >
      <div
        class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:px-6 lg:px-8"
      >
        <div class="flex items-center gap-2 font-medium">
          <UIcon name="i-lucide-shield-check" class="size-4 text-primary" />
          <span>SSE Store · Verified Multi-Platform Releases</span>
        </div>
        <div class="flex items-center gap-3">
          <div class="flex items-center gap-1.5">
            <NuxtLink
              v-for="t in themes"
              :key="t.id"
              :to="t.route"
              class="rounded-md px-2 py-0.5 font-mono text-[11px] transition-colors"
              :class="
                uiTheme === t.id
                  ? 'bg-muted text-highlighted font-semibold'
                  : 'hover:text-highlighted'
              "
            >
              {{ t.route }}
            </NuxtLink>
          </div>
          <span>·</span>
          <span class="font-mono text-[11px]">v3.0.0</span>
        </div>
      </div>
    </footer>

    <!-- Mobile Clean Single-Row Bottom Tab Bar (replaces cramped double top header) -->
    <nav
      aria-label="Mobile Navigation"
      class="fixed inset-x-0 bottom-0 z-50 flex h-15 items-center justify-around border-t border-default bg-elevated/90 px-2 backdrop-blur-xl sm:hidden"
    >
      <NuxtLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors"
        :class="
          item.active
            ? isLinear
              ? 'text-highlighted font-semibold'
              : 'text-primary font-semibold'
            : 'text-muted'
        "
      >
        <UIcon :name="item.icon" class="size-5" />
        <span>{{ item.label }}</span>
      </NuxtLink>
    </nav>
  </div>
</template>
