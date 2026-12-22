<script setup lang="ts">
const route = useRoute();
const { user, loading } = useApkAuth();

const nextPath = computed(() => String(route.query.next || "/"));
const errorMsg = computed(() =>
  route.query.error ? String(route.query.error) : null
);
const loginHref = computed(
  () => `/api/auth/login?next=${encodeURIComponent(nextPath.value)}`
);
</script>

<template>
  <div class="mx-auto mt-10 max-w-md">
    <UCard :ui="{ body: 'space-y-5 p-6 sm:p-8' }">
      <div class="flex flex-col items-center gap-3 text-center">
        <span
          class="inline-flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30"
        >
          <UIcon name="i-lucide-shield-check" class="size-7" />
        </span>
        <div>
          <h1 class="text-xl font-black tracking-tight text-highlighted">
            Sign in with SSE Accounts
          </h1>
          <p class="mt-1 text-xs leading-relaxed text-muted">
            Downloads on SSE Store are protected by SSE World SSO so your personal
            download history and update notifications stay synced.
          </p>
        </div>
      </div>

      <UAlert
        v-if="errorMsg"
        color="error"
        variant="soft"
        icon="i-lucide-alert-triangle"
        title="Sign-in Error"
        :description="errorMsg"
      />

      <div v-if="loading" class="space-y-3">
        <USkeleton class="h-10 w-full rounded-xl" />
      </div>

      <div v-else-if="user" class="space-y-3 text-center">
        <UAlert
          color="success"
          variant="soft"
          icon="i-lucide-check-circle-2"
          :title="`Signed in as ${user.name}`"
          :description="user.email"
        />
        <UButton
          :to="nextPath"
          color="primary"
          block
          icon="i-lucide-arrow-right"
          label="Continue"
        />
      </div>

      <div v-else class="space-y-3">
        <UButton
          :to="loginHref"
          external
          color="primary"
          size="lg"
          block
          icon="i-lucide-log-in"
          label="Continue with SSE Accounts"
        />
        <UButton
          to="/"
          color="neutral"
          variant="ghost"
          size="sm"
          block
          icon="i-lucide-arrow-left"
          label="Back to Storefront"
        />
      </div>
    </UCard>
  </div>
</template>
