<script setup lang="ts">
const route = useRoute();
const { user, initClient } = useApkAuth();

onMounted(() => {
  initClient();
});

const isStoreActive = computed(
  () =>
    route.path === "/" ||
    (route.path.startsWith("/app/") && route.path !== "/app/add") ||
    route.path.startsWith("/org/")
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
  if (user.value) {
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
  <div class="min-h-screen flex flex-col bg-default text-default overflow-x-clip">
    <TopNavbar />

    <main
      class="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pb-12 sm:pt-7 lg:px-8"
    >
      <slot />
    </main>

    <!-- Desktop Footer -->
    <footer class="hidden sm:block border-t border-default bg-elevated/50">
      <div
        class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:px-6 lg:px-8"
      >
        <div class="flex items-center gap-2 font-medium">
          <UIcon name="i-lucide-shield-check" class="size-4 text-primary" />
          <span>SSE Store · Verified Multi-Platform Releases</span>
        </div>
        <div class="flex items-center gap-3">
          <NuxtLink to="/studio" class="hover:text-highlighted transition-colors">
            Publisher Studio
          </NuxtLink>
          <span>·</span>
          <span class="font-mono text-[11px]">v3.3.0</span>
        </div>
      </div>
    </footer>

    <!-- Mobile Bottom Tab Bar -->
    <nav
      aria-label="Mobile Navigation"
      class="fixed inset-x-0 bottom-0 z-50 flex h-15 items-center justify-around border-t border-default bg-elevated/90 px-2 backdrop-blur-xl sm:hidden"
    >
      <NuxtLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors"
        :class="item.active ? 'text-primary font-semibold' : 'text-muted'"
      >
        <UIcon :name="item.icon" class="size-5" />
        <span>{{ item.label }}</span>
      </NuxtLink>
    </nav>
  </div>
</template>
