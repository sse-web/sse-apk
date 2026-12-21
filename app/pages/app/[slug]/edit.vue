<script setup lang="ts">
const route = useRoute();
const slug = computed(() => decodeURIComponent(String(route.params.slug || "")));
</script>

<template>
  <AppWizardForm mode="edit" :edit-slug="slug" />
</template>
