"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { PlatformIcon } from "@/components/PlatformIcon";
import { PLATFORM_MAP } from "@/lib/platforms";
import type { ApkAppDTO } from "@/lib/types";

export default function ApkStudioDashboardPage() {
  const { user, loading: authLoading } = useApkAuth();
  const [apps, setApps] = useState<ApkAppDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const loadApps = useCallback(async () => {
    if (!user?.isAdmin) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/apps", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const d = await res.json();
        setApps((d.apps || []) as ApkAppDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  async function quickToggle(
    app: ApkAppDTO,
    patch: { published?: boolean; featured?: boolean }
  ) {
    setBusySlug(app.slug);
    try {
      const res = await fetch("/api/admin/apps", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: app.slug, ...patch }),
      });
      if (res.ok) {
        flash(`Updated "${app.name}".`);
        await loadApps();
      }
    } finally {
      setBusySlug(null);
    }
  }

  async function handleDeleteApp(app: ApkAppDTO) {
    if (!confirm(`Delete "${app.name}" and all its release links?`)) return;
    setBusySlug(app.slug);
    try {
      const res = await fetch(
        `/api/admin/apps?slug=${encodeURIComponent(app.slug)}`,
        { method: "DELETE", credentials: "include" }
      );
      if (res.ok) {
        flash(`Deleted "${app.name}".`);
        await loadApps();
      }
    } finally {
      setBusySlug(null);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [apps, query]);

  const totalFiles = useMemo(
    () => apps.reduce((s, a) => s + a.releases.length, 0),
    [apps]
  );
  const totalDownloads = useMemo(
    () => apps.reduce((s, a) => s + a.totalDownloads, 0),
    [apps]
  );

  if (authLoading) {
    return <div className="apk-card h-72 animate-pulse rounded-3xl" />;
  }

  if (!user?.isAdmin) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <Lock className="mx-auto h-9 w-9 text-rose-400" />
        <h1 className="apk-text-primary text-lg font-black">
          Admin Studio Access Required
        </h1>
        <p className="apk-text-muted text-xs">
          Only SSE Admins or Heads can publish APKs, EXEs, IPAs, and release
          packages.
        </p>
        <Link
          href="/"
          className="inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white"
        >
          Back to SSE APK
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="apk-hero space-y-5 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-400">
              <Wrench className="h-3 w-3" />
              SSE APK Publisher Studio
            </span>
            <h1 className="apk-text-primary mt-2 text-2xl font-black">
              Manage Apps &amp; Multi-OS Releases
            </h1>
            <p className="apk-text-secondary mt-1 text-xs">
              Use the guided 4-step wizard at <code>/app/add</code> and{" "}
              <code>/app/[slug]/edit</code> to publish and maintain builds.
            </p>
          </div>

          <Link
            href="/app/add"
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 sm:self-center"
          >
            <Plus className="h-4 w-4" />
            Add New App
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted text-[10px] font-bold uppercase">
              Total Apps
            </div>
            <div className="apk-text-primary mt-0.5 text-xl font-black">
              {apps.length}
            </div>
          </div>
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted text-[10px] font-bold uppercase">
              Total Files
            </div>
            <div className="mt-0.5 text-xl font-black text-cyan-400">
              {totalFiles}
            </div>
          </div>
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted text-[10px] font-bold uppercase">
              Downloads
            </div>
            <div className="mt-0.5 text-xl font-black text-emerald-400">
              {totalDownloads}
            </div>
          </div>
        </div>
      </section>

      {toast && (
        <div className="apk-card flex items-center gap-2 rounded-2xl border-emerald-500/40 px-4 py-3 text-xs font-bold text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      <div className="relative sm:max-w-sm">
        <Search className="apk-text-muted pointer-events-none absolute left-3 top-2.5 h-4 w-4" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your apps..."
          className="apk-input w-full rounded-xl py-2 pl-9 pr-8 text-xs"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="apk-text-muted absolute right-2.5 top-2 p-0.5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((n) => (
            <div key={n} className="apk-card h-40 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="apk-card rounded-3xl p-10 text-center">
          <div className="apk-text-primary text-sm font-extrabold">
            No matching apps
          </div>
          <Link
            href="/app/add"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Add First App
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((app) => (
            <div
              key={app.slug}
              className={`apk-card flex flex-col justify-between gap-4 rounded-3xl p-5 ${
                app.published ? "" : "opacity-70"
              }`}
            >
              <div className="flex items-start gap-3">
                <AppIconBadge
                  name={app.name}
                  accent={app.accent}
                  icon={app.icon}
                  iconSvg={app.iconSvg}
                  size="md"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/app/${encodeURIComponent(app.slug)}`}
                      className="apk-text-primary truncate text-sm font-black hover:text-emerald-400"
                    >
                      {app.name}
                    </Link>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                      {app.category}
                    </span>
                    {!app.published && (
                      <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-400">
                        Draft
                      </span>
                    )}
                    {app.featured && (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-400">
                        <Sparkles className="h-2.5 w-2.5" />
                        Featured
                      </span>
                    )}
                  </div>
                  <div className="apk-text-muted font-mono text-[11px]">
                    {app.releases.length} files · {app.totalDownloads} downloads
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {app.availablePlatforms.map((p) => (
                      <span
                        key={p}
                        className="apk-inset apk-text-secondary inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                      >
                        <PlatformIcon platform={p} className="h-3 w-3" />
                        {PLATFORM_MAP[p].shortLabel}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="apk-divider flex flex-wrap items-center justify-end gap-2 border-t pt-3">
                <button
                  type="button"
                  disabled={busySlug === app.slug}
                  onClick={() =>
                    void quickToggle(app, { published: !app.published })
                  }
                  className="apk-inset apk-text-secondary inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold hover:border-emerald-500"
                >
                  {app.published ? (
                    <>
                      <EyeOff className="h-3 w-3 text-amber-400" />
                      Hide
                    </>
                  ) : (
                    <>
                      <Eye className="h-3 w-3 text-emerald-400" />
                      Publish
                    </>
                  )}
                </button>
                <Link
                  href={`/app/${encodeURIComponent(app.slug)}`}
                  className="apk-inset apk-text-secondary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold hover:border-emerald-500"
                >
                  View
                  <ExternalLink className="h-3 w-3" />
                </Link>
                <Link
                  href={`/app/${encodeURIComponent(app.slug)}/edit`}
                  className="apk-inset apk-text-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold hover:border-emerald-500"
                >
                  <Edit3 className="h-3.5 w-3.5 text-emerald-400" />
                  Edit
                </Link>
                <button
                  type="button"
                  disabled={busySlug === app.slug}
                  onClick={() => void handleDeleteApp(app)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/20 disabled:opacity-45"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
