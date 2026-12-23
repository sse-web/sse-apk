"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Package, Search, Sparkles, X } from "lucide-react";
import { AppCard } from "@/components/AppCard";
import { AppIconBadge } from "@/components/AppIconBadge";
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

  const recommendedApps = useMemo(() => {
    const curated = apps.filter((a) => a.recommended || a.featured);
    return curated.length > 0 ? curated : apps.slice(0, 6);
  }, [apps]);

  const showRecommended =
    !loading &&
    recommendedApps.length > 0 &&
    !query.trim() &&
    selectedPlatform === "all" &&
    categoryFilter === "all";

  return (
    <div className="space-y-5">
      {/* Compact Header (Hero Section Removed) */}
      <div className="space-y-1">
        <h1 className="apk-text-primary text-2xl font-black tracking-tight sm:text-3xl">
          App Store
        </h1>
        <p className="apk-text-secondary text-xs sm:text-sm">
          Verified builds for Android and all platforms.
        </p>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="apk-text-muted pointer-events-none absolute left-3.5 top-3 h-4 w-4" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search apps..."
          className="apk-input w-full rounded-xl py-2.5 pl-10 pr-9 text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="apk-text-muted absolute right-3 top-2.5 cursor-pointer p-0.5"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Platform Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedPlatform("all")}
          className={`shrink-0 cursor-pointer rounded-full px-4 py-2 text-xs font-extrabold transition ${
            selectedPlatform === "all" ? "apk-btn-primary" : "apk-pill"
          }`}
        >
          All Platforms
        </button>
        {PLATFORMS.map((plat) => {
          const active = selectedPlatform === plat.id;
          return (
            <button
              key={plat.id}
              type="button"
              onClick={() => setSelectedPlatform(active ? "all" : plat.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                active ? "apk-btn-primary" : "apk-pill"
              }`}
            >
              <PlatformIcon platform={plat.id} className="h-3.5 w-3.5 shrink-0" />
              <span>{plat.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Category Filter Pills */}
      {categories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              categoryFilter === "all"
                ? "apk-inset apk-text-primary"
                : "apk-text-muted hover:opacity-80"
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(active ? "all" : cat)}
                className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "apk-inset apk-text-primary"
                    : "apk-text-muted hover:opacity-80"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}

      {/* Recommended For You Horizontal Strip */}
      {showRecommended && (
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="apk-text-primary inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider">
              <Sparkles className="apk-accent-emerald h-3.5 w-3.5" />
              Recommended For You
            </div>
            <span className="apk-text-muted text-[11px] font-semibold">
              Curated SSE Apps
            </span>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-1">
            {recommendedApps.map((app) => (
              <Link
                key={app.slug}
                href={`/app/${encodeURIComponent(app.slug)}`}
                className="apk-card flex w-68 shrink-0 items-center gap-3 rounded-2xl p-3.5 no-underline transition hover:-translate-y-0.5 sm:w-72"
              >
                <AppIconBadge
                  name={app.name}
                  accent={app.accent}
                  icon={app.icon}
                  iconSvg={app.iconSvg}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="apk-text-primary truncate text-sm font-black">
                    {app.name}
                  </div>
                  <div className="apk-text-secondary mt-0.5 truncate text-xs">
                    {app.tagline || app.category}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Apps List / Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <div key={n} className="apk-card h-36 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : apps.length === 0 ? (
        <div className="apk-card rounded-2xl p-10 text-center">
          <Package className="apk-accent-emerald mx-auto h-9 w-9" />
          <h2 className="apk-text-primary mt-3 text-sm font-black">
            No matching apps found
          </h2>
          <p className="apk-text-muted mt-1 text-xs">
            Try clearing your search or switching platform filters.
          </p>
          {(selectedPlatform !== "all" || categoryFilter !== "all" || query.trim()) && (
            <button
              type="button"
              onClick={() => {
                setSelectedPlatform("all");
                setCategoryFilter("all");
                setQuery("");
              }}
              className="apk-btn-primary mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
            >
              Show All Apps
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {apps.map((app) => (
            <AppCard
              key={app.slug}
              app={app}
              preferredPlatform={selectedPlatform === "all" ? null : selectedPlatform}
            />
          ))}
        </div>
      )}
    </div>
  );
}
