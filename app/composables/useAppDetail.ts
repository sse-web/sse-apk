import type {
  ApkAppDTO,
  PlatformId,
  ReleaseBuildDTO,
} from "../../shared/types/apk";
import {
  compareVersionsDesc,
  pickBestReleaseForPlatform,
} from "../../shared/utils/platforms";

export interface VersionGroup {
  version: string;
  createdAt: string;
  changelog: string;
  isLatest: boolean;
  isPrerelease: boolean;
  isDeprecated: boolean;
  releases: ReleaseBuildDTO[];
}

export function useAppDetail(slugRef: Ref<string> | ComputedRef<string>) {
  const toast = useToast();
  const { user, detectedOs } = useApkAuth();

  const { data, pending, error, refresh } = useFetch<{ app: ApkAppDTO }>(
    () => `/api/apps/${encodeURIComponent(slugRef.value)}`,
    {
      watch: [slugRef],
    }
  );

  const app = computed(() => data.value?.app || null);

  const selectedPlatform = ref<PlatformId | "all">("all");
  const selectedEdition = ref<string>("all");
  const channelFilter = ref<"all" | "stable" | "prerelease" | "deprecated">("all");
  const releaseSearch = ref("");
  const openAccordionValues = ref<string[]>([]);

  const qrRelease = ref<ReleaseBuildDTO | null>(null);
  const qrOpen = computed({
    get: () => Boolean(qrRelease.value),
    set: (v: boolean) => {
      if (!v) qrRelease.value = null;
    },
  });

  const syncing = ref(false);
  const deprecateModalOpen = ref(false);
  const savingDeprecated = ref(false);
  const draftDeprecatedRules = ref<string[]>([]);

  watch(
    app,
    (val) => {
      if (val) {
        draftDeprecatedRules.value = [...(val.deprecatedVersions || [])];
      }
    },
    { immediate: true }
  );

  const availablePlatforms = computed<PlatformId[]>(() => {
    if (!app.value) return [];
    const set = new Set<PlatformId>();
    for (const r of app.value.releases) set.add(r.platform);
    return Array.from(set);
  });

  const availableEditions = computed<string[]>(() => {
    if (!app.value) return [];
    const set = new Set<string>();
    for (const r of app.value.releases) {
      if (r.edition) set.add(r.edition);
    }
    return Array.from(set);
  });

  const primaryDownload = computed<ReleaseBuildDTO | null>(() => {
    if (!app.value) return null;
    const targetOs =
      selectedPlatform.value === "all" ? detectedOs.value : selectedPlatform.value;
    return (
      pickBestReleaseForPlatform(
        app.value.releases,
        targetOs,
        selectedEdition.value === "all" ? null : selectedEdition.value
      ) ||
      app.value.releases.find((r) => r.isLatest && !r.isDeprecated) ||
      app.value.releases.find((r) => !r.isDeprecated) ||
      null
    );
  });

  const allVersionGroups = computed<VersionGroup[]>(() => {
    if (!app.value) return [];
    const map = new Map<string, VersionGroup>();
    for (const r of app.value.releases) {
      const key = r.version || "0.0.0";
      let g = map.get(key);
      if (!g) {
        g = {
          version: key,
          createdAt: r.createdAt,
          changelog: r.changelog || "",
          isLatest: Boolean(r.isLatest),
          isPrerelease: Boolean(r.isPrerelease),
          isDeprecated: Boolean(r.isDeprecated),
          releases: [],
        };
        map.set(key, g);
      }
      g.releases.push(r);
      if (r.isLatest) g.isLatest = true;
      if (r.isPrerelease) g.isPrerelease = true;
      if (r.isDeprecated) g.isDeprecated = true;
      if (!g.changelog && r.changelog) g.changelog = r.changelog;
      if (r.createdAt > g.createdAt) g.createdAt = r.createdAt;
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.isLatest !== b.isLatest) return a.isLatest ? -1 : 1;
      const cmp = compareVersionsDesc(a.version, b.version);
      if (cmp !== 0) return cmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
  });

  const allKnownVersions = computed(() =>
    allVersionGroups.value.map((g) => g.version)
  );

  const channelCounts = computed(() => {
    let stable = 0;
    let prerelease = 0;
    let deprecated = 0;
    for (const g of allVersionGroups.value) {
      if (g.isDeprecated) deprecated++;
      else if (g.isPrerelease) prerelease++;
      else stable++;
    }
    return {
      all: allVersionGroups.value.length,
      stable,
      prerelease,
      deprecated,
    };
  });

  const filteredGroups = computed<VersionGroup[]>(() => {
    const q = releaseSearch.value.trim().toLowerCase();
    return allVersionGroups.value
      .map((g) => {
        if (channelFilter.value === "stable" && (g.isPrerelease || g.isDeprecated)) {
          return null;
        }
        if (channelFilter.value === "prerelease" && (!g.isPrerelease || g.isDeprecated)) {
          return null;
        }
        if (channelFilter.value === "deprecated" && !g.isDeprecated) {
          return null;
        }

        const matchingReleases = g.releases.filter((r) => {
          if (selectedPlatform.value !== "all" && r.platform !== selectedPlatform.value) {
            return false;
          }
          if (selectedEdition.value !== "all" && r.edition !== selectedEdition.value) {
            return false;
          }
          if (q) {
            const hay = `${g.version} ${r.fileName} ${r.edition} ${r.platform} ${r.arch}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        if (matchingReleases.length === 0) return null;
        return { ...g, releases: matchingReleases };
      })
      .filter((x): x is VersionGroup => Boolean(x));
  });

  const latestGroup = computed<VersionGroup | null>(
    () =>
      filteredGroups.value.find(
        (g) => g.isLatest && !g.isPrerelease && !g.isDeprecated
      ) || null
  );

  const olderGroups = computed<VersionGroup[]>(() =>
    filteredGroups.value.filter((g) => g.version !== latestGroup.value?.version)
  );

  const olderAccordionItems = computed(() =>
    olderGroups.value.map((g) => ({
      value: g.version,
      label: `v${g.version}`,
      group: g,
    }))
  );

  const channelTabs = computed(() => [
    { id: "all" as const, label: "All", count: channelCounts.value.all },
    { id: "stable" as const, label: "Stable", count: channelCounts.value.stable },
    {
      id: "prerelease" as const,
      label: "Pre-release",
      count: channelCounts.value.prerelease,
    },
    {
      id: "deprecated" as const,
      label: "Deprecated",
      count: channelCounts.value.deprecated,
    },
  ]);

  function expandAllOlder() {
    openAccordionValues.value = olderGroups.value.map((g) => g.version);
  }

  function collapseAllOlder() {
    openAccordionValues.value = [];
  }

  function formatDate(iso: string) {
    if (!iso) return "";
    try {
      return new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  }

  function buildDownloadUrl(release: ReleaseBuildDTO) {
    if (!app.value) return "#";
    return `/api/download?slug=${encodeURIComponent(app.value.slug)}&releaseId=${encodeURIComponent(release.id)}`;
  }

  async function handleShare() {
    if (!app.value || !import.meta.client) return;
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${app.value.name} — SSE Store`,
          text: app.value.tagline || `Download ${app.value.name} on SSE Store`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast.add({
        title: "Link copied",
        description: "App page link copied to clipboard.",
        color: "success",
        icon: "i-lucide-check",
      });
    } catch {
      /* cancelled */
    }
  }

  async function handleSyncGitHub() {
    if (!app.value) return;
    syncing.value = true;
    try {
      await $fetch("/api/admin/sync", {
        method: "POST",
        body: { slug: app.value.slug },
      });
      await refresh();
      toast.add({
        title: "GitHub synced",
        description: "Latest releases refreshed from GitHub.",
        color: "success",
        icon: "i-lucide-refresh-cw",
      });
    } catch (err: unknown) {
      toast.add({
        title: "Sync failed",
        description: err instanceof Error ? err.message : "Could not sync GitHub.",
        color: "error",
        icon: "i-lucide-alert-circle",
      });
    } finally {
      syncing.value = false;
    }
  }

  async function saveDeprecatedRules() {
    if (!app.value) return;
    savingDeprecated.value = true;
    try {
      await $fetch("/api/admin/apps", {
        method: "PATCH",
        body: {
          id: app.value.id,
          deprecatedVersions: draftDeprecatedRules.value,
        },
      });
      await refresh();
      deprecateModalOpen.value = false;
      toast.add({
        title: "Deprecation rules updated",
        description: `${draftDeprecatedRules.value.length} rule(s) active.`,
        color: "success",
        icon: "i-lucide-shield-ban",
      });
    } catch (err: unknown) {
      toast.add({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not save rules.",
        color: "error",
      });
    } finally {
      savingDeprecated.value = false;
    }
  }

  return {
    user,
    app,
    pending,
    error,
    refresh,
    selectedPlatform,
    selectedEdition,
    channelFilter,
    releaseSearch,
    openAccordionValues,
    qrRelease,
    qrOpen,
    syncing,
    deprecateModalOpen,
    savingDeprecated,
    draftDeprecatedRules,
    availablePlatforms,
    availableEditions,
    primaryDownload,
    allVersionGroups,
    allKnownVersions,
    channelTabs,
    filteredGroups,
    latestGroup,
    olderGroups,
    olderAccordionItems,
    expandAllOlder,
    collapseAllOlder,
    formatDate,
    buildDownloadUrl,
    handleShare,
    handleSyncGitHub,
    saveDeprecatedRules,
  };
}
