<script setup lang="ts">
import BentoAppDetail from "~/components/themes/bento/BentoAppDetail.vue";
import LinearAppDetail from "~/components/themes/linear/LinearAppDetail.vue";
import ExpressiveAppDetail from "~/components/themes/expressive/ExpressiveAppDetail.vue";

const route = useRoute();
const { isLinear, isExpressive } = useUiTheme();
const slug = computed(() => String(route.params.slug || ""));
</script>

<template>
  <LinearAppDetail v-if="isLinear" :slug="slug" />
  <ExpressiveAppDetail v-else-if="isExpressive" :slug="slug" />
  <BentoAppDetail v-else :slug="slug" />
</template>
