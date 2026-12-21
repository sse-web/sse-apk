<script setup lang="ts">
const { initClient } = useApkAuth();

onMounted(() => {
  initClient();
});
</script>

<template>
  <div class="min-h-screen flex flex-col bg-default text-default">
    <TopNavbar />

    <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
      <slot />
    </main>

    <footer class="border-t border-default bg-elevated/60">
      <div
        class="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:px-6 lg:px-8"
      >
        <div class="flex items-center gap-2 font-medium">
          <UIcon name="i-lucide-shield-check" class="size-4 text-primary" />
          <span>SSE APK · Official Multi-Platform App Distribution Hub</span>
        </div>
        <div class="flex items-center gap-3">
          <span>Protected by SSE Accounts SSO</span>
          <span>·</span>
          <span class="font-mono text-[11px]">v3.0.0 · Nuxt UI</span>
        </div>
      </div>
    </footer>
  </div>
</template>
