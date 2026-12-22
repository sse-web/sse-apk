<script setup lang="ts">
import ExpressiveAppDetail from "~/components/themes/expressive/ExpressiveAppDetail.vue";

const route = useRoute();
const { setUiTheme } = useUiTheme();
setUiTheme("expressive");
const slug = computed(() => String(route.params.slug || ""));
</script>

<template>
  <ExpressiveAppDetail :slug="slug" />
</template>
