<script setup lang="ts">
import type { DropdownMenuItem } from "@nuxt/ui";

const route = useRoute();
const { user, loading, accountsUrl, signOut } = useApkAuth();

const signInHref = computed(() => {
  const next = route.fullPath || "/";
  return `/api/auth/login?next=${encodeURIComponent(next)}`;
});

const menuItems = computed<DropdownMenuItem[][]>(() => {
  if (!user.value) return [];
  const items: DropdownMenuItem[][] = [
    [
      {
        label: user.value.name,
        description: user.value.username
          ? `@${user.value.username} · ${user.value.sseRole}`
          : user.value.email,
        type: "label",
      },
    ],
    [
      {
        label: "My Downloads",
        icon: "i-lucide-download",
        to: "/downloads",
      },
      ...(user.value.isAdmin
        ? [
            {
              label: "Publisher Studio",
              icon: "i-lucide-shield",
              to: "/studio",
            },
            {
              label: "Add New App",
              icon: "i-lucide-plus-circle",
              to: "/app/add",
            },
          ]
        : []),
      {
        label: "SSE Accounts",
        icon: "i-lucide-external-link",
        to: accountsUrl.value,
        target: "_blank",
      },
    ],
    [
      {
        label: "Sign Out",
        icon: "i-lucide-log-out",
        color: "error",
        onSelect: () => {
          void signOut();
        },
      },
    ],
  ];
  return items;
});
</script>

<template>
  <USkeleton v-if="loading" class="h-8 w-24 rounded-xl" />

  <UButton
    v-else-if="!user"
    :to="signInHref"
    external
    color="primary"
    variant="solid"
    size="sm"
    icon="i-lucide-log-in"
    label="Sign In"
  />

  <UDropdownMenu v-else :items="menuItems" :content="{ align: 'end' }">
    <UButton color="neutral" variant="outline" size="sm" class="gap-2">
      <UAvatar
        :src="user.image || undefined"
        :alt="user.name"
        size="2xs"
      />
      <span class="hidden max-w-28 truncate text-xs font-bold sm:inline">
        {{ user.name }}
      </span>
      <UBadge
        v-if="user.isAdmin"
        color="primary"
        variant="subtle"
        size="xs"
        label="Admin"
        class="hidden md:inline-flex"
      />
      <UIcon name="i-lucide-chevron-down" class="size-3.5 text-muted" />
    </UButton>
  </UDropdownMenu>
</template>
