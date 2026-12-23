"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Download,
  Filter,
  Lock,
  Package,
  Search,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppCard } from "@/components/AppCard";
import { CustomSelect, type SelectOption } from "@/components/CustomSelect";
import { PlatformIcon } from "@/components/PlatformIcon";
import { ALL_FILE_FORMATS, PLATFORMS, PLATFORM_MAP } from "@/lib/platforms";
import type { ApkAppDTO, PlatformId } from "@/lib/types";

type SortOption = "default" | "downloads" | "updated" | "name";

const SORT_OPTIONS: SelectOption[] = [
  { value: "default", label: "Sort: Featured" },
  { value: "downloads", label: "Sort: Most Downloaded" },
  { value: "updated", label: "Sort: Recently Updated" },
  { value: "name", label: "Sort: Name (A–Z)" },
];

export default function HomePage() {
  const { user, detectedOs, osReady } = useApkAuth();

  const [apps, setApps] = useState<ApkAppDTO[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [totalApps, setTotalApps] = useState(0);
  const [totalBuilds, setTotalBuilds] = useState(0);
  const [totalDownloads, setTotalDownloads] = useState(0);
  const [loading, setLoading] = useState(true);

  // Multi-select OS filter + Match mode + Format + Category + Sort + Search
  const [selectedPlatforms, setSelectedPlatforms] = useState<PlatformId[]>([]);
  const [matchMode, setMatchMode] = useState<"any" | "all">("any");
  const [formatFilter, setFormatFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortOption>("default");
  const [query, setQuery] = useState("");

  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(
    null
  );

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedPlatforms.length > 0) {
        qs.set("platforms", selectedPlatforms.join(","));
        qs.set("match", matchMode);
      }
      if (formatFilter !== "all") qs.set("format", formatFilter);
      if (categoryFilter !== "all") qs.set("category", categoryFilter);
      if (query.trim()) qs.set("q", query.trim());

      const res = await fetch(`/api/apps?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const d = await res.json();
        setApps((d.apps || []) as ApkAppDTO[]);
        setCategories((d.categories || []) as string[]);
        setTotalApps(Number(d.totalApps || 0));
        setTotalBuilds(Number(d.totalBuilds || 0));
        setTotalDownloads(Number(d.totalDownloads || 0));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedPlatforms, matchMode, formatFilter, categoryFilter, query]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCatalog();
    }, 140);
    return () => window.clearTimeout(t);
  }, [loadCatalog]);

  function togglePlatform(plat: PlatformId) {
    setSelectedPlatforms((prev) =>
      prev.includes(plat) ? prev.filter((p) => p !== plat) : [...prev, plat]
    );
  }

  function clearFilters() {
    setSelectedPlatforms([]);
    setMatchMode("any");
    setFormatFilter("all");
    setCategoryFilter("all");
    setSortBy("default");
    setQuery("");
  }

  const sortedApps = useMemo(() => {
    if (sortBy === "default") return apps;
    const copy = [...apps];
    if (sortBy === "downloads") {
      copy.sort((a, b) => b.totalDownloads - a.totalDownloads);
    } else if (sortBy === "updated") {
      copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } else if (sortBy === "name") {
      copy.sort((a, b) => a.name.localeCompare(b.name));
    }
    return copy;
  }, [apps, sortBy]);

  const formatOptions = useMemo<SelectOption[]>(
    () => [
      { value: "all", label: "All File Formats" },
      ...ALL_FILE_FORMATS.map((f) => ({ value: f.value, label: f.label })),
    ],
    []
  );

  const categoryOptions = useMemo<SelectOption[]>(
    () => [
      { value: "all", label: "All Categories" },
      ...categories.map((c) => ({ value: c, label: c })),
    ],
    [categories]
  );

  const detectedMeta = PLATFORM_MAP[detectedOs];
  const hasFilters =
    selectedPlatforms.length > 0 ||
    formatFilter !== "all" ||
    categoryFilter !== "all" ||
    sortBy !== "default" ||
    query.trim().length > 0;

  const cardPreferredPlatform: PlatformId | null =
    selectedPlatforms.length === 1 ? selectedPlatforms[0] : null;

  return (
    <div className="space-y-7">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[1400] flex max-w-sm items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold shadow-2xl ${
            toast.isError ? "apk-badge-deprecated" : "apk-badge-latest"
          }`}
        >
          {toast.isError ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Dynamic OS Hero Banner */}
      <section className="apk-hero rounded-3xl p-6 sm:p-9">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="apk-badge-latest inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                <Sparkles className="h-3 w-3" />
                SSE APK · Official Release Vault
              </span>
              {osReady && (
                <span className="apk-inset apk-text-primary inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-bold">
                  <span style={{ color: detectedMeta.accent }}>
                    <PlatformIcon platform={detectedOs} className="h-3.5 w-3.5" />
                  </span>
                  Detected: {detectedMeta.label} ({detectedMeta.primaryExt})
                </span>
              )}
            </div>

            <h1 className="apk-text-primary text-3xl font-black tracking-tight sm:text-5xl">
              All SSE Apps &amp;{" "}
              <span className="bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 bg-clip-text text-transparent">
                Multi-OS Downloads
              </span>
            </h1>

            <p className="apk-text-secondary text-sm leading-relaxed sm:text-base">
              Download verified Android{" "}
              <code className="apk-inset apk-text-primary rounded px-1.5 py-0.5 font-mono text-xs font-bold">
                .apk
              </code>
              , Windows{" "}
              <code className="apk-inset apk-text-primary rounded px-1.5 py-0.5 font-mono text-xs font-bold">
                .exe
              </code>
              , macOS{" "}
              <code className="apk-inset apk-text-primary rounded px-1.5 py-0.5 font-mono text-xs font-bold">
                .dmg
              </code>
              , Linux{" "}
              <code className="apk-inset apk-text-primary rounded px-1.5 py-0.5 font-mono text-xs font-bold">
                .AppImage
              </code>
              , and iOS{" "}
              <code className="apk-inset apk-text-primary rounded px-1.5 py-0.5 font-mono text-xs font-bold">
                .ipa
              </code>{" "}
              releases. Latest builds are highlighted clearly, with pre-releases
              and older versions neatly organized inside each app.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {osReady && (
                <button
                  type="button"
                  onClick={() => setSelectedPlatforms([detectedOs])}
                  className="apk-btn-primary inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold"
                >
                  <PlatformIcon platform={detectedOs} className="h-4 w-4" />
                  Show {detectedMeta.label} ({detectedMeta.primaryExt}) Builds
                </button>
              )}

              {!user && (
                <Link
                  href="/sign-in"
                  className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
                >
                  <Lock className="apk-accent-amber h-3.5 w-3.5" />
                  Sign in with SSE Accounts to Download
                </Link>
              )}

              {user?.isAdmin && (
                <Link
                  href="/app/add"
                  className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
                >
                  <Wrench className="apk-accent-sky h-3.5 w-3.5" />
                  Add App
                </Link>
              )}
            </div>
          </div>

          {/* Live Stats */}
          <div className="grid grid-cols-3 gap-2.5 lg:w-80 lg:grid-cols-1">
            <div className="apk-inset rounded-2xl px-4 py-3">
              <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                Published Apps
              </div>
              <div className="apk-text-primary mt-0.5 text-2xl font-black">
                {totalApps}
              </div>
            </div>
            <div className="apk-inset rounded-2xl px-4 py-3">
              <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                Platform Builds
              </div>
              <div className="apk-accent-cyan mt-0.5 text-2xl font-black">
                {totalBuilds}
              </div>
            </div>
            <div className="apk-inset rounded-2xl px-4 py-3">
              <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
                Total Downloads
              </div>
              <div className="apk-accent-emerald mt-0.5 text-2xl font-black">
                {totalDownloads}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Select OS Filter + File Format + Category + Sort + Search Bar */}
      <section className="apk-card space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <Filter className="apk-accent-emerald h-3.5 w-3.5" />
            <span className="apk-text-primary">
              Filter by Operating System
            </span>
            {selectedPlatforms.length > 0 && (
              <span className="apk-badge-latest rounded-md px-2 py-0.5 font-mono text-[10px]">
                {selectedPlatforms.length} selected
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedPlatforms.length > 1 && (
              <div className="apk-inset inline-flex rounded-xl p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setMatchMode("any")}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
                    matchMode === "any"
                      ? "bg-emerald-600 text-white"
                      : "apk-text-muted"
                  }`}
                >
                  Match Any OS
                </button>
                <button
                  type="button"
                  onClick={() => setMatchMode("all")}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
                    matchMode === "all"
                      ? "bg-emerald-600 text-white"
                      : "apk-text-muted"
                  }`}
                >
                  Match All OS
                </button>
              </div>
            )}

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="apk-btn-danger inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold"
              >
                <X className="h-3 w-3" />
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Multi-Select OS Buttons */}
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((plat) => {
            const active = selectedPlatforms.includes(plat.id);
            const isYours = osReady && detectedOs === plat.id;
            return (
              <button
                key={plat.id}
                type="button"
                onClick={() => togglePlatform(plat.id)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                  active ? "apk-pill-active" : "apk-pill"
                }`}
              >
                <span style={{ color: plat.accent }}>
                  <PlatformIcon platform={plat.id} className="h-4 w-4 shrink-0" />
                </span>
                <span>{plat.label}</span>
                <span className="apk-text-muted font-mono text-[10px]">
                  {plat.primaryExt}
                </span>
                {isYours && (
                  <span className="apk-badge-edition rounded px-1.5 py-0.5 text-[9px] font-extrabold">
                    Your OS
                  </span>
                )}
                {active && <Check className="h-3.5 w-3.5" />}
              </button>
            );
          })}
        </div>

        {/* Search + Format + Category + Sort Dropdowns */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search className="apk-text-muted pointer-events-none absolute left-3 top-2.5 h-4 w-4" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search apps, .apk, .exe, .ipa, .dmg, versions..."
              className="apk-input w-full rounded-xl py-2 pl-9 pr-8 text-xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="apk-text-muted absolute right-2.5 top-2 p-0.5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="sm:col-span-3">
            <CustomSelect
              value={formatFilter}
              onChange={setFormatFilter}
              options={formatOptions}
              searchable
            />
          </div>
          <div className="sm:col-span-2">
            <CustomSelect
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={categoryOptions}
            />
          </div>
          <div className="sm:col-span-2">
            <CustomSelect
              value={sortBy}
              onChange={(v) => setSortBy(v as SortOption)}
              options={SORT_OPTIONS}
            />
          </div>
        </div>
      </section>

      {/* Apps Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <div key={n} className="apk-card h-64 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : sortedApps.length === 0 ? (
        <div className="apk-card rounded-3xl p-12 text-center">
          <Package className="apk-accent-emerald mx-auto h-10 w-10" />
          <h2 className="apk-text-primary mt-3 text-base font-black">
            No matching apps found
          </h2>
          <p className="apk-text-muted mt-1 text-xs">
            Try clearing some OS filters or searching for another file format.
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="apk-btn-primary mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
            >
              Show All Apps
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="apk-text-muted font-semibold">
              Showing <strong className="apk-text-primary">{sortedApps.length}</strong>{" "}
              app{sortedApps.length === 1 ? "" : "s"}
            </span>
            {sortBy !== "default" && (
              <span className="apk-text-muted inline-flex items-center gap-1 text-[11px] font-semibold">
                <ArrowUpDown className="h-3 w-3" />
                {SORT_OPTIONS.find((s) => s.value === sortBy)?.label}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {sortedApps.map((app) => (
              <AppCard
                key={app.slug}
                app={app}
                preferredPlatform={cardPreferredPlatform}
                onDownloadStatus={showToast}
              />
            ))}
          </div>
        </div>
      )}

      {/* Login Gate Security Note */}
      {!user && (
        <section className="apk-card flex flex-col items-start justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="apk-badge-prerelease inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <Lock className="h-5 w-5" />
            </span>
            <div>
              <div className="apk-text-primary text-sm font-extrabold">
                Verified SSE Account Required for Downloads
              </div>
              <p className="apk-text-secondary text-xs">
                Sign in once with SSE Accounts to unlock all APK, EXE, DMG,
                Linux, and IPA downloads plus personal download history &amp;
                update alerts.
              </p>
            </div>
          </div>
          <Link
            href="/sign-in"
            className="apk-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold"
          >
            <Download className="h-3.5 w-3.5" />
            Sign In Now
          </Link>
        </section>
      )}
    </div>
  );
}
