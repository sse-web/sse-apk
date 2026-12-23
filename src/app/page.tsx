"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Package, Search, X } from "lucide-react";
import { AppCard } from "@/components/AppCard";
import { FeaturedHero } from "@/components/FeaturedHero";
import { FeaturedMarquee } from "@/components/FeaturedMarquee";
import { useSavedApps } from "@/lib/saved-apps";
import { PlatformIcon } from "@/components/PlatformIcon";
import { PLATFORMS } from "@/lib/platforms";
import type { ApkAppDTO, PlatformId } from "@/lib/types";

export default function HomePage() {
  const [apps, setApps] = useState<ApkAppDTO[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPlatform, setSelectedPlatform] = useState<PlatformId | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState<"default" | "popular" | "recent" | "name">("default");
  const [savedOnly, setSavedOnly] = useState(false);
  const { saved, toggleSaved } = useSavedApps();

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedPlatform !== "all") {
        qs.set("platforms", selectedPlatform);
      }
      if (categoryFilter !== "all") qs.set("category", categoryFilter);
      if (query.trim()) qs.set("q", query.trim());

      const res = await fetch(`/api/apps?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const d = await res.json();
        setApps((d.apps || []) as ApkAppDTO[]);
        setCategories((d.categories || []) as string[]);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedPlatform, categoryFilter, query]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCatalog();
    }, 120);
    return () => window.clearTimeout(t);
  }, [loadCatalog]);

  // Ctrl/Cmd + K or "/" focuses search.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const featuredApp = useMemo(() => {
    const curated = apps.find((a) => a.featured) || apps.find((a) => a.recommended);
    return curated || apps[0] || null;
  }, [apps]);

  const featuredList = useMemo(
    () => apps.filter((a) => a.featured || a.recommended),
    [apps]
  );

  const visibleApps = useMemo(() => {
    const list = savedOnly ? apps.filter((a) => saved.includes(a.slug)) : [...apps];
    const newest = (a: ApkAppDTO) =>
      a.releases.reduce((max, r) => Math.max(max, Date.parse(r.createdAt) || 0), 0);
    if (sort === "popular") list.sort((a, b) => b.totalDownloads - a.totalDownloads);
    if (sort === "recent") list.sort((a, b) => newest(b) - newest(a));
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [apps, saved, savedOnly, sort]);

  const isFiltering =
    Boolean(query.trim()) || selectedPlatform !== "all" || categoryFilter !== "all";
  const showFeatured = !loading && !isFiltering && featuredApp !== null;

  return (
    <div className="space-y-8 sm:space-y-10">
      {showFeatured && featuredApp ? (
        <div className="pt-2 sm:pt-6">
          <FeaturedHero app={featuredApp} />
        </div>
      ) : (
        <div className="space-y-1 pt-1">
          <h1 className="apk-display apk-text-primary text-3xl font-bold sm:text-4xl">
            {isFiltering ? "Search results" : "SSE Store"}
          </h1>
          <p className="apk-text-secondary text-sm">
            Verified builds for Android, Windows, macOS, Linux and iOS.
          </p>
        </div>
      )}

      {showFeatured && featuredList.length > 1 && <FeaturedMarquee apps={featuredList} />}

      <section className="space-y-4" aria-label="All apps">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="apk-display apk-text-primary text-xl font-semibold sm:text-2xl">
            {savedOnly ? "Saved apps" : isFiltering ? `${apps.length} app${apps.length === 1 ? "" : "s"} found` : "All apps"}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              aria-pressed={savedOnly}
              className={`h-9 cursor-pointer rounded-[10px] px-3 text-[13px] font-medium ${savedOnly ? "apk-chip apk-chip-on" : "apk-chip"}`}
            >
              Saved ({saved.length})
            </button>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              aria-label="Sort apps"
              className="apk-input h-9 rounded-[10px] px-2 text-[13px]"
            >
              <option value="default">Recommended</option>
              <option value="popular">Most downloaded</option>
              <option value="recent">Recently updated</option>
              <option value="name">A to Z</option>
            </select>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="apk-text-muted pointer-events-none absolute left-4 top-3.5 h-[18px] w-[18px]" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps, versions, platforms"
            aria-label="Search apps"
            className="apk-input h-12 w-full rounded-2xl pl-11 pr-20 text-[15px]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="apk-text-muted absolute right-3.5 top-3.5 cursor-pointer p-0.5"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <kbd className="apk-text-muted absolute right-3.5 top-3.5 hidden rounded-md border px-1.5 py-0.5 text-[11px] sm:block apk-divider">
              Ctrl K
            </kbd>
          )}
        </div>

        {/* Platform chips */}
        <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => setSelectedPlatform("all")}
            aria-pressed={selectedPlatform === "all"}
            className={`h-9 shrink-0 cursor-pointer rounded-[10px] px-3.5 text-[13px] font-medium ${
              selectedPlatform === "all" ? "apk-chip apk-chip-on" : "apk-chip"
            }`}
          >
            All platforms
          </button>
          {PLATFORMS.map((plat) => {
            const active = selectedPlatform === plat.id;
            return (
              <button
                key={plat.id}
                type="button"
                onClick={() => setSelectedPlatform(active ? "all" : plat.id)}
                aria-pressed={active}
                className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-[10px] px-3.5 text-[13px] font-medium ${
                  active ? "apk-chip apk-chip-on" : "apk-chip"
                }`}
              >
                <PlatformIcon platform={plat.id} className="h-4 w-4 shrink-0" />
                {plat.shortLabel}
              </button>
            );
          })}

          {categories.length > 0 && (
            <>
              <span className="apk-divider mx-1 hidden h-5 shrink-0 border-l sm:block" />
              {categories.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(active ? "all" : cat)}
                    aria-pressed={active}
                    className={`h-9 shrink-0 cursor-pointer rounded-[10px] px-3.5 text-[13px] font-medium ${
                      active ? "apk-chip apk-chip-on" : "apk-chip"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </>
          )}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((n) => (
              <div key={n} className="apk-card h-36 animate-pulse rounded-3xl" />
            ))}
          </div>
        ) : visibleApps.length === 0 ? (
          <div className="apk-card rounded-3xl p-10 text-center">
            <Package className="apk-accent-emerald mx-auto h-9 w-9" />
            <h3 className="apk-text-primary mt-3 text-base font-semibold">{savedOnly ? "No saved apps yet" : "No apps match"}</h3>
            <p className="apk-text-muted mt-1 text-sm">
              {savedOnly ? "Tap the heart on any app to keep it here." : "Clear the search or pick a different platform."}
            </p>
            {(isFiltering || savedOnly) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedPlatform("all");
                  setCategoryFilter("all");
                  setQuery("");
                  setSavedOnly(false);
                }}
                className="apk-btn-primary mt-5 inline-flex cursor-pointer items-center rounded-xl px-5 py-2.5 text-sm"
              >
                Show all apps
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleApps.map((app) => (
              <AppCard
                key={app.slug}
                app={app}
                preferredPlatform={selectedPlatform === "all" ? null : selectedPlatform}
                saved={saved.includes(app.slug)}
                onToggleSaved={() => toggleSaved(app.slug)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
