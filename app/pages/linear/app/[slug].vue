<script setup lang="ts">
import LinearAppDetail from "~/components/themes/linear/LinearAppDetail.vue";

const route = useRoute();
const { setUiTheme } = useUiTheme();
setUiTheme("linear");
const slug = computed(() => String(route.params.slug || ""));
</script>

<template>
  <LinearAppDetail :slug="slug" />
</template>
