<script setup lang="ts">
import BentoAppDetail from "~/components/themes/bento/BentoAppDetail.vue";

const route = useRoute();
const slug = computed(() => String(route.params.slug || ""));
</script>

<template>
  <BentoAppDetail :slug="slug" />
</template>
