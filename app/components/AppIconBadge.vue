<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    name: string;
    accent?: string;
    icon?: string | null;
    iconSvg?: string | null;
    size?: "sm" | "md" | "lg";
  }>(),
  {
    accent: "#10b981",
    icon: null,
    iconSvg: null,
    size: "md",
  }
);

const imgFailed = ref(false);

watch(
  () => props.icon,
  () => {
    imgFailed.value = false;
  }
);

const initials = computed(() => {
  const words = props.name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return props.name.slice(0, 2).toUpperCase() || "AP";
});

const svgDims = computed(() =>
  props.size === "sm"
    ? "size-9 rounded-xl p-1.5 text-xs"
    : props.size === "lg"
      ? "size-14 rounded-2xl p-3 text-base"
      : "size-11 rounded-2xl p-2 text-xs"
);

const imgDims = computed(() =>
  props.size === "sm"
    ? "size-9 rounded-xl p-1"
    : props.size === "lg"
      ? "size-14 rounded-2xl p-1.5"
      : "size-11 rounded-2xl p-1"
);
</script>

<template>
  <span
    v-if="icon && !imgFailed"
    :class="[
      'inline-flex shrink-0 items-center justify-center overflow-hidden',
      imgDims,
    ]"
    :style="{
      backgroundColor: `${accent}16`,
      border: `1px solid ${accent}38`,
    }"
  >
    <img
      :src="icon"
      :alt="name"
      class="h-full w-full rounded-lg object-contain"
      @error="imgFailed = true"
    />
  </span>

  <span
    v-else-if="iconSvg"
    :class="[
      'inline-flex shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full',
      svgDims,
    ]"
    :style="{
      backgroundColor: `${accent}1c`,
      color: accent,
      border: `1px solid ${accent}40`,
    }"
    v-html="iconSvg"
  />

  <span
    v-else
    :class="[
      'inline-flex shrink-0 items-center justify-center font-black tracking-tight',
      svgDims,
    ]"
    :style="{
      backgroundColor: `${accent}1e`,
      color: accent,
      border: `1px solid ${accent}45`,
    }"
  >
    {{ initials }}
  </span>
</template>
