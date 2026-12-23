<script setup lang="ts">
import type { PlatformId } from "../../shared/types/apk";

const props = withDefaults(
  defineProps<{
    platform: PlatformId;
    class?: string;
  }>(),
  {
    class: "size-4",
  }
);

const iconName = computed(() => {
  switch (props.platform) {
    case "android":
      return "i-lucide-smartphone";
    case "windows":
      return "i-lucide-monitor";
    case "macos":
      return "i-lucide-laptop";
    case "linux":
      return "i-lucide-terminal";
    case "ios":
      return "i-lucide-tablet";
    default:
      return "i-lucide-package";
  }
});
</script>

<template>
  <UIcon :name="iconName" :class="props.class" />
</template>
