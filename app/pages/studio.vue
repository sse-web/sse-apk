<script setup lang="ts">
import type { ApkAppDTO, DeveloperOrgDTO } from "../../shared/types/apk";

const { user, loading: authLoading } = useApkAuth();
const toast = useToast();

const apps = ref<ApkAppDTO[]>([]);
const organization = ref<DeveloperOrgDTO | null>(null);
const loading = ref(true);
const mongoConfigured = ref(true);
const syncingAll = ref(false);
const busySlug = ref<string | null>(null);
const activeFilter = ref<"all" | "pending" | "approved" | "rejected">("all");

// Organization onboarding / edit form state
const editingOrg = ref(false);
const savingOrg = ref(false);
const orgName = ref("");
const orgSlug = ref("");
const orgDescription = ref("");
const orgWebsiteUrl = ref("");
const orgGithubUrl = ref("");
const orgLogo = ref("");
const orgError = ref<string | null>(null);

function populateOrgForm(org: DeveloperOrgDTO | null) {
  orgName.value = org?.name || "";
  orgSlug.value = org?.slug || "";
  orgDescription.value = org?.description || "";
  orgWebsiteUrl.value = org?.websiteUrl || "";
  orgGithubUrl.value = org?.githubUrl || "";
  orgLogo.value = org?.logo || "";
}

async function loadStudio() {
  if (!user.value) {
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const data = await $fetch<{
      apps: ApkAppDTO[];
      organization: DeveloperOrgDTO | null;
      mongoConfigured: boolean;
    }>("/api/admin/apps");
    apps.value = data.apps || [];
    organization.value = data.organization || null;
    mongoConfigured.value = data.mongoConfigured !== false;
    populateOrgForm(organization.value);
  } catch {
    apps.value = [];
  } finally {
    loading.value = false;
  }
}

watch(
  () => [authLoading.value, user.value?.sub],
  ([isLoading]) => {
    if (!isLoading) void loadStudio();
  },
  { immediate: true }
);

const needsOrgOnboarding = computed(
  () => Boolean(user.value && !user.value.isAdmin && !organization.value)
);

const pendingApps = computed(() =>
  apps.value.filter((a) => a.approvalStatus === "pending")
);

const filteredApps = computed(() => {
  if (activeFilter.value === "all") return apps.value;
  return apps.value.filter((a) => a.approvalStatus === activeFilter.value);
});

async function saveOrganization() {
  orgError.value = null;
  if (orgName.value.trim().length < 2) {
    orgError.value = "Organization name must be at least 2 characters.";
    return;
  }
  savingOrg.value = true;
  try {
    const res = await $fetch<{ ok: boolean; organization: DeveloperOrgDTO }>(
      "/api/studio/organization",
      {
        method: "POST",
        body: {
          name: orgName.value.trim(),
          slug: orgSlug.value.trim() || undefined,
          description: orgDescription.value.trim(),
          websiteUrl: orgWebsiteUrl.value.trim(),
          githubUrl: orgGithubUrl.value.trim(),
          logo: orgLogo.value.trim(),
        },
      }
    );
    organization.value = res.organization;
    editingOrg.value = false;
    await loadStudio();
    toast.add({
      title: "Organization Saved",
      description: `"${res.organization.name}" is now your publisher identity across SSE Store.`,
      color: "success",
      icon: "i-lucide-building-2",
    });
  } catch (err: any) {
    orgError.value =
      err?.data?.error || err?.message || "Could not save organization.";
  } finally {
    savingOrg.value = false;
  }
}

async function handleOrgLogoUpload(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  if (file.size > 240_000) {
    orgError.value = "Logo image must be under 240 KB.";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      orgLogo.value = reader.result;
    }
  };
  reader.readAsDataURL(file);
}

async function reviewApp(app: ApkAppDTO, decision: "approved" | "rejected") {
  let note = "";
  if (decision === "rejected") {
    const entered = window.prompt(
      `Optional rejection reason for "${app.name}" (shown to the developer):`,
      ""
    );
    if (entered === null) return;
    note = entered.trim();
  }
  busySlug.value = app.slug;
  try {
    await $fetch(`/api/admin/apps/${encodeURIComponent(app.slug)}/review`, {
      method: "POST",
      body: { decision, note },
    });
    await loadStudio();
    toast.add({
      title: decision === "approved" ? "App Approved" : "App Rejected",
      description:
        decision === "approved"
          ? `${app.name} is now live on SSE Store.`
          : `${app.name} was marked as rejected.`,
      color: decision === "approved" ? "success" : "warning",
    });
  } catch {
    toast.add({
      title: "Review Failed",
      description: "Could not update approval status.",
      color: "error",
    });
  } finally {
    busySlug.value = null;
  }
}

async function handleSyncAll() {
  syncingAll.value = true;
  try {
    const res = await $fetch<{ syncedApps: number }>("/api/admin/sync", {
      method: "POST",
      body: {},
    });
    await loadStudio();
    toast.add({
      title: "GitHub Sync Complete",
      description: `Refreshed ${res.syncedApps} live-synced app(s).`,
      color: "success",
      icon: "i-lucide-refresh-cw",
    });
  } catch {
    toast.add({
      title: "Sync Failed",
      description: "Could not refresh GitHub releases.",
      color: "error",
    });
  } finally {
    syncingAll.value = false;
  }
}

async function toggleField(app: ApkAppDTO, field: "published" | "featured") {
  busySlug.value = app.slug;
  try {
    await $fetch("/api/admin/apps", {
      method: "PATCH",
      body: { slug: app.slug, [field]: !app[field] },
    });
    await loadStudio();
    toast.add({
      title: "Updated",
      description: `${app.name} ${field} status updated.`,
      color: "success",
    });
  } catch {
    toast.add({
      title: "Update Failed",
      description: "Could not save change.",
      color: "error",
    });
  } finally {
    busySlug.value = null;
  }
}

async function deleteApp(app: ApkAppDTO) {
  if (
    !window.confirm(
      `Delete "${app.name}" permanently from SSE Store? This cannot be undone.`
    )
  ) {
    return;
  }
  busySlug.value = app.slug;
  try {
    await $fetch(`/api/admin/apps?slug=${encodeURIComponent(app.slug)}`, {
      method: "DELETE",
    });
    await loadStudio();
    toast.add({
      title: "Deleted",
      description: `${app.name} removed from SSE Store.`,
      color: "warning",
    });
  } catch {
    toast.add({
      title: "Delete Failed",
      description: "Could not delete app.",
      color: "error",
    });
  } finally {
    busySlug.value = null;
  }
}

const totalDownloads = computed(() =>
  apps.value.reduce((s, a) => s + (a.totalDownloads || 0), 0)
);
const liveSyncedCount = computed(
  () => apps.value.filter((a) => a.githubSync?.enabled).length
);
</script>

<template>
  <div class="space-y-6">
    <div v-if="authLoading || loading" class="space-y-4">
      <USkeleton class="h-14 rounded-2xl" />
      <USkeleton class="h-48 rounded-2xl" />
    </div>

    <!-- Sign-in Required -->
    <UCard v-else-if="!user" class="mx-auto mt-10 max-w-md py-8 text-center">
      <div class="flex flex-col items-center gap-3">
        <UIcon name="i-lucide-user-check" class="size-9 text-primary" />
        <h1 class="text-lg font-black text-highlighted">Sign In to Publisher Studio</h1>
        <p class="text-xs text-muted">
          Sign in with your SSE Account to register your Developer Organization and submit apps to SSE Store.
        </p>
        <UButton
          to="/api/auth/login?next=/studio"
          external
          color="primary"
          icon="i-lucide-log-in"
          label="Sign In with SSE Account"
        />
      </div>
    </UCard>

    <!-- Mandatory Developer Organization Onboarding (or Edit Organization) -->
    <UCard
      v-else-if="needsOrgOnboarding || editingOrg"
      class="mx-auto max-w-xl"
      :ui="{ body: 'p-5 sm:p-6 space-y-5' }"
    >
      <div class="flex items-start justify-between gap-3">
        <div>
          <UBadge color="primary" variant="subtle" size="xs" class="mb-2">
            Developer Identity
          </UBadge>
          <h1 class="text-xl font-black text-highlighted">
            {{ organization ? "Edit Developer Organization" : "Set Up Your Developer Organization" }}
          </h1>
          <p class="mt-1 text-xs text-muted">
            Your organization name is used as the official Developer Name on all your apps and creates your public publisher page on SSE Store.
          </p>
        </div>
        <UButton
          v-if="organization"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="xs"
          @click="editingOrg = false"
        />
      </div>

      <UAlert
        v-if="orgError"
        color="error"
        variant="soft"
        icon="i-lucide-alert-circle"
        :title="orgError"
      />

      <div class="space-y-4">
        <UFormField label="Organization / Developer Name *" required>
          <UInput
            v-model="orgName"
            placeholder="e.g. SSE World Labs, PixelForge Studio"
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="Public Organization Handle (URL slug)"
          help="Used for your public developer page: /org/your-handle"
        >
          <UInput
            v-model="orgSlug"
            placeholder="auto-generated-from-name"
            class="w-full font-mono"
          />
        </UFormField>

        <UFormField label="About Organization">
          <UTextarea
            v-model="orgDescription"
            :rows="3"
            placeholder="Short bio about your team or the apps you build..."
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField label="Website URL">
            <UInput
              v-model="orgWebsiteUrl"
              placeholder="https://example.com"
              class="w-full"
            />
          </UFormField>
          <UFormField label="GitHub Organization URL">
            <UInput
              v-model="orgGithubUrl"
              placeholder="https://github.com/your-org"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField label="Organization Logo (URL or PNG/WebP upload)">
          <div class="flex flex-wrap items-center gap-3">
            <AppIconBadge
              :name="orgName || 'Org'"
              :icon="orgLogo || null"
              accent="#10b981"
              size="md"
            />
            <UInput
              v-model="orgLogo"
              placeholder="https://... or upload image"
              class="flex-1 min-w-[180px]"
            />
            <label
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-default bg-muted/60 px-3 py-2 text-xs font-semibold text-highlighted hover:bg-muted"
            >
              <UIcon name="i-lucide-upload" class="size-3.5" />
              <span>Upload</span>
              <input
                type="file"
                accept="image/png,image/webp,image/jpeg"
                class="hidden"
                @change="handleOrgLogoUpload"
              />
            </label>
          </div>
        </UFormField>
      </div>

      <div class="flex items-center justify-end gap-2 border-t border-default pt-4">
        <UButton
          v-if="organization"
          color="neutral"
          variant="outline"
          label="Cancel"
          @click="editingOrg = false"
        />
        <UButton
          color="primary"
          icon="i-lucide-check"
          :loading="savingOrg"
          :label="organization ? 'Save Organization' : 'Continue to Studio'"
          @click="saveOrganization"
        />
      </div>
    </UCard>

    <!-- Main Studio Dashboard -->
    <template v-else>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-2xl font-black tracking-tight text-highlighted sm:text-3xl">
              Publisher Studio
            </h1>
            <UBadge
              :color="user.isAdmin ? 'primary' : 'info'"
              variant="subtle"
              size="xs"
            >
              {{ user.isAdmin ? "SSE Admin / Owner" : "Developer" }}
            </UBadge>
          </div>
          <p class="mt-0.5 text-xs text-muted">
            {{
              user.isAdmin
                ? "Approve community apps, manage GitHub Live Sync, and publish directly to SSE Store."
                : "Submit apps under your Developer Organization. New apps go live once approved by SSE Admins."
            }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            v-if="user.isAdmin"
            color="neutral"
            variant="outline"
            icon="i-lucide-refresh-cw"
            :loading="syncingAll"
            label="Sync All GitHub"
            @click="handleSyncAll"
          />
          <UButton
            to="/app/add"
            color="primary"
            icon="i-lucide-plus"
            label="Add New App"
          />
        </div>
      </div>

      <!-- Developer Organization Banner -->
      <UCard :ui="{ body: 'flex flex-wrap items-center justify-between gap-4 p-4' }">
        <div class="flex items-center gap-3 min-w-0">
          <AppIconBadge
            :name="organization?.name || 'SSE World Labs'"
            :icon="organization?.logo || null"
            accent="#10b981"
            size="md"
          />
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="truncate text-sm font-extrabold text-highlighted">
                {{ organization?.name || "No Organization Linked Yet" }}
              </span>
              <UBadge
                v-if="organization?.verified"
                color="primary"
                variant="subtle"
                size="xs"
              >
                Verified
              </UBadge>
            </div>
            <p class="truncate text-xs text-muted">
              {{
                organization
                  ? `Public page: /org/${organization.slug} · Used as Developer Name on all your apps`
                  : "Optional for SSE Admins — create an organization to customize your public publisher page."
              }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <UButton
            v-if="organization"
            :to="`/org/${organization.slug}`"
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-external-link"
            label="Public Page"
          />
          <UButton
            size="xs"
            color="neutral"
            variant="soft"
            icon="i-lucide-building-2"
            :label="organization ? 'Edit Org' : 'Set Up Org'"
            @click="editingOrg = true"
          />
        </div>
      </UCard>

      <UAlert
        v-if="!mongoConfigured"
        color="warning"
        variant="soft"
        icon="i-lucide-database"
        title="MongoDB Not Configured"
        description="Running in read-only seed fallback mode. Configure MONGODB_URI to create or edit apps."
      />

      <!-- Stats -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <UCard :ui="{ body: 'p-4' }">
          <div class="text-xs font-semibold text-muted">
            {{ user.isAdmin ? "Total Apps" : "My Apps" }}
          </div>
          <div class="mt-1 text-2xl font-black text-highlighted">
            {{ apps.length }}
          </div>
        </UCard>
        <UCard :ui="{ body: 'p-4' }">
          <div class="text-xs font-semibold text-muted">Pending Approval</div>
          <div class="mt-1 text-2xl font-black text-warning">
            {{ pendingApps.length }}
          </div>
        </UCard>
        <UCard :ui="{ body: 'p-4' }">
          <div class="text-xs font-semibold text-muted">Live GitHub Synced</div>
          <div class="mt-1 text-2xl font-black text-info">
            {{ liveSyncedCount }}
          </div>
        </UCard>
        <UCard :ui="{ body: 'p-4' }">
          <div class="text-xs font-semibold text-muted">Total Downloads</div>
          <div class="mt-1 text-2xl font-black text-primary">
            {{ totalDownloads.toLocaleString() }}
          </div>
        </UCard>
      </div>

      <!-- Status Filter Tabs -->
      <div class="flex flex-wrap items-center gap-1.5">
        <UButton
          v-for="tab in [
            { id: 'all', label: 'All Apps', count: apps.length },
            { id: 'pending', label: 'Pending Approval', count: pendingApps.length },
            { id: 'approved', label: 'Approved', count: apps.filter((a) => a.approvalStatus === 'approved').length },
            { id: 'rejected', label: 'Rejected', count: apps.filter((a) => a.approvalStatus === 'rejected').length },
          ]"
          :key="tab.id"
          size="xs"
          :color="activeFilter === tab.id ? 'primary' : 'neutral'"
          :variant="activeFilter === tab.id ? 'solid' : 'outline'"
          class="rounded-full"
          @click="activeFilter = tab.id as any"
        >
          {{ tab.label }}
          <span class="ml-1 font-mono opacity-80">{{ tab.count }}</span>
        </UButton>
      </div>

      <!-- Apps List -->
      <div v-if="filteredApps.length > 0" class="space-y-3">
        <UCard
          v-for="app in filteredApps"
          :key="app.slug"
          :ui="{ body: 'flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between' }"
        >
          <div class="flex min-w-0 items-start gap-3">
            <AppIconBadge
              :name="app.name"
              :accent="app.accent"
              :icon="app.icon"
              :icon-svg="app.iconSvg"
              size="md"
            />
            <div class="min-w-0 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <NuxtLink
                  :to="`/app/${encodeURIComponent(app.slug)}`"
                  class="text-sm font-black text-highlighted hover:text-primary"
                >
                  {{ app.name }}
                </NuxtLink>
                <UBadge
                  v-if="app.approvalStatus === 'pending'"
                  color="warning"
                  variant="subtle"
                  size="xs"
                  icon="i-lucide-clock"
                  label="Pending Approval"
                />
                <UBadge
                  v-else-if="app.approvalStatus === 'rejected'"
                  color="error"
                  variant="subtle"
                  size="xs"
                  icon="i-lucide-x-circle"
                  label="Rejected"
                />
                <UBadge
                  v-else
                  color="success"
                  variant="subtle"
                  size="xs"
                  icon="i-lucide-check-circle"
                  label="Approved"
                />
                <UBadge
                  :color="app.published ? 'neutral' : 'neutral'"
                  variant="outline"
                  size="xs"
                  :label="app.published ? 'Published' : 'Draft'"
                />
                <UBadge
                  v-if="app.featured"
                  color="warning"
                  variant="subtle"
                  size="xs"
                  label="Featured"
                />
              </div>

              <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
                <NuxtLink
                  v-if="app.organizationSlug"
                  :to="`/org/${app.organizationSlug}`"
                  class="font-semibold text-primary hover:underline"
                >
                  {{ app.developerName }}
                </NuxtLink>
                <span v-else>{{ app.developerName }}</span>
                <span>·</span>
                <span class="font-mono">{{ app.releases.length }} builds</span>
                <span>·</span>
                <span>{{ app.totalDownloads }} downloads</span>
                <span v-if="app.ownerUsername">· by @{{ app.ownerUsername }}</span>
              </div>

              <p
                v-if="app.approvalStatus === 'rejected' && app.approvalNote"
                class="text-xs text-error"
              >
                Reason: {{ app.approvalNote }}
              </p>
            </div>
          </div>

          <!-- Actions -->
          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
            <!-- Admin Approve / Reject buttons -->
            <template v-if="user.isAdmin && app.approvalStatus !== 'approved'">
              <UButton
                size="xs"
                color="success"
                icon="i-lucide-check"
                :loading="busySlug === app.slug"
                label="Approve"
                @click="reviewApp(app, 'approved')"
              />
              <UButton
                v-if="app.approvalStatus === 'pending'"
                size="xs"
                color="error"
                variant="soft"
                icon="i-lucide-x"
                :loading="busySlug === app.slug"
                label="Reject"
                @click="reviewApp(app, 'rejected')"
              />
            </template>

            <UButton
              :to="`/app/${encodeURIComponent(app.slug)}/edit`"
              size="xs"
              color="neutral"
              variant="outline"
              icon="i-lucide-pencil"
              label="Edit"
            />
            <UButton
              v-if="user.isAdmin"
              size="xs"
              color="neutral"
              variant="ghost"
              :icon="app.featured ? 'i-lucide-star-off' : 'i-lucide-star'"
              :loading="busySlug === app.slug"
              @click="toggleField(app, 'featured')"
            />
            <UButton
              size="xs"
              color="error"
              variant="ghost"
              icon="i-lucide-trash-2"
              :loading="busySlug === app.slug"
              @click="deleteApp(app)"
            />
          </div>
        </UCard>
      </div>

      <UCard v-else class="py-12 text-center">
        <div class="flex flex-col items-center gap-2">
          <UIcon name="i-lucide-package-plus" class="size-9 text-muted" />
          <p class="text-sm font-bold text-highlighted">No apps in this view yet</p>
          <p class="text-xs text-muted">
            Click "Add New App" to auto-fetch your app schema from GitHub and publish.
          </p>
          <UButton to="/app/add" color="primary" size="sm" icon="i-lucide-plus" class="mt-2">
            Add New App
          </UButton>
        </div>
      </UCard>
    </template>
  </div>
</template>
