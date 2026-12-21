<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";
import type { UiThemeId } from "~/composables/useUiTheme";

const props = withDefaults(
  defineProps<{
    compact?: boolean;
  }>(),
  { compact: false }
);

const route = useRoute();
const router = useRouter();
const { uiTheme, currentThemeMeta, themes, setUiTheme } = useUiTheme();

function selectTheme(id: UiThemeId) {
  setUiTheme(id);
  // If user is currently on one of the dedicated theme routes (/bento, /linear, /expressive), keep URL in sync
  if (["/bento", "/linear", "/expressive"].includes(route.path)) {
    const target = themes.find((t) => t.id === id);
    if (target && target.route !== route.path) {
      router.push(target.route);
    }
  }
}

const menuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: "Switch UI Style",
      type: "label",
    },
    ...themes.map((t) => ({
      label: t.name,
      description: `${t.route} · ${t.tagline}`,
      icon: t.icon,
      checked: uiTheme.value === t.id,
      type: "checkbox" as const,
      onUpdateChecked: () => selectTheme(t.id),
      onSelect: () => selectTheme(t.id),
    })),
  ],
]);
</script>

<template>
  <UDropdownMenu
    :items="menuItems"
    :content="{ align: 'end', sideOffset: 8 }"
    :ui="{ content: 'w-72' }"
  >
    <UButton
      color="neutral"
      variant="ghost"
      size="sm"
      :icon="currentThemeMeta.icon"
      :aria-label="`UI Style: ${currentThemeMeta.name}`"
      class="font-medium"
    >
      <span v-if="!props.compact" class="hidden sm:inline text-xs">
        {{ currentThemeMeta.shortName }}
      </span>
    </UButton>
  </UDropdownMenu>
</template>
