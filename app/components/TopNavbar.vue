<script setup lang="ts">
const route = useRoute();
const { user } = useApkAuth();

const isStoreActive = computed(
  () =>
    route.path === "/" ||
    route.path.startsWith("/app/") ||
    route.path.startsWith("/org/")
);

const navLinks = computed(() => {
  const items = [
    {
      label: "Store",
      to: "/",
      icon: "i-lucide-store",
      active: isStoreActive.value && route.path !== "/app/add",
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
  <header
    class="sticky top-0 z-40 h-15 border-b border-default bg-default/85 backdrop-blur-xl"
  >
    <div
      class="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"
    >
      <NuxtLink to="/" class="flex items-center gap-2.5 shrink-0">
        <div
          class="flex size-8.5 items-center justify-center rounded-xl bg-primary text-white shadow-xs"
        >
          <UIcon name="i-lucide-package-check" class="size-4.5" />
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[15px] font-bold tracking-tight text-highlighted">
            SSE Store
          </span>
          <UBadge
            color="primary"
            variant="subtle"
            size="xs"
            class="hidden sm:inline-flex font-mono"
          >
            v3.3.0
          </UBadge>
        </div>
      </NuxtLink>

      <!-- Centered Desktop Navigation -->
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
        <UColorModeButton size="sm" />
        <AppLauncher />
        <UserAvatarMenu />
      </div>
    </div>
  </header>
</template>
