"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Webhook,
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
  const [syncingAll, setSyncingAll] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [origin, setOrigin] = useState("https://sse-apk.vercel.app");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3400);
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

  async function handleSync(slug?: string) {
    if (slug) setBusySlug(slug);
    else setSyncingAll(true);
    try {
      const res = await fetch("/api/admin/sync", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(slug ? { slug } : {}),
      });
      const j = await res.json();
      if (res.ok) {
        flash(
          slug
            ? `Synced "${slug}" live (${j.fileCount} matching files).`
            : `Synced ${j.syncedApps} auto-fetched app(s) from GitHub Releases.`
        );
        await loadApps();
      }
    } finally {
      setBusySlug(null);
      setSyncingAll(false);
    }
  }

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
    if (!confirm(`Delete "${app.name}" and its settings?`)) return;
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
        a.category.toLowerCase().includes(q) ||
        (a.githubSync?.repo || "").toLowerCase().includes(q)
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
  const autoSyncedCount = useMemo(
    () => apps.filter((a) => a.githubSync?.enabled).length,
    [apps]
  );

  const webhookUrl = `${origin}/api/webhooks/github`;

  if (authLoading) {
    return <div className="apk-card h-72 animate-pulse rounded-3xl" />;
  }

  if (!user?.isAdmin) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <Lock className="apk-accent-rose mx-auto h-9 w-9" />
        <h1 className="apk-text-primary text-lg font-black">
          Admin Studio Access Required
        </h1>
        <p className="apk-text-muted text-xs">
          Only SSE Admins or Heads can publish APKs, EXEs, IPAs, and release
          packages.
        </p>
        <Link
          href="/"
          className="apk-btn-primary inline-block rounded-xl px-5 py-2.5 text-xs font-extrabold"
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
            <span className="apk-badge-live inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
              <Wrench className="h-3 w-3" />
              SSE APK Publisher Studio
            </span>
            <h1 className="apk-text-primary mt-2 text-2xl font-black">
              Manage Apps &amp; Auto-Synced Releases
            </h1>
            <p className="apk-text-secondary mt-1 text-xs">
              Connect any GitHub repo to auto-fetch APKs/EXEs/IPAs live with
              pre-release &amp; deprecation controls.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {autoSyncedCount > 0 && (
              <button
                type="button"
                disabled={syncingAll}
                onClick={() => void handleSync()}
                className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold disabled:opacity-50"
              >
                <RefreshCw
                  className={`apk-accent-cyan h-4 w-4 ${
                    syncingAll ? "animate-spin" : ""
                  }`}
                />
                {syncingAll ? "Syncing..." : "Sync All GitHub"}
              </button>
            )}
            <Link
              href="/app/add"
              className="apk-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-5 py-2.5 text-xs font-extrabold"
            >
              <Plus className="h-4 w-4" />
              Add New App
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
              Total Apps
            </div>
            <div className="apk-text-primary mt-0.5 text-xl font-black">
              {apps.length}
            </div>
          </div>
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
              Auto-Synced
            </div>
            <div className="apk-accent-cyan mt-0.5 text-xl font-black">
              {autoSyncedCount}
            </div>
          </div>
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
              Live Files
            </div>
            <div className="apk-accent-sky mt-0.5 text-xl font-black">
              {totalFiles}
            </div>
          </div>
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
              Downloads
            </div>
            <div className="apk-accent-emerald mt-0.5 text-xl font-black">
              {totalDownloads}
            </div>
          </div>
        </div>
      </section>

      {toast && (
        <div className="apk-badge-latest flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Optional GitHub Webhook Info Strip */}
      <div className="apk-card flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5 text-xs">
          <Webhook className="apk-accent-cyan mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="apk-text-primary font-extrabold">
              Instant GitHub Release Webhook (Optional)
            </div>
            <p className="apk-text-secondary text-[11px]">
              Add this URL under GitHub Repo → Settings → Webhooks (event:{" "}
              <strong>Releases</strong>) for instant cache refresh when you
              publish a new APK.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(webhookUrl).catch(() => {});
            setCopiedWebhook(true);
            window.setTimeout(() => setCopiedWebhook(false), 1600);
          }}
          className="apk-btn-secondary inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 font-mono text-[11px] font-bold"
        >
          {copiedWebhook ? (
            <>
              <Check className="apk-accent-emerald h-3.5 w-3.5" />
              <span className="apk-accent-emerald">Copied URL</span>
            </>
          ) : (
            <>
              <Copy className="apk-accent-cyan h-3.5 w-3.5" />
              <span>Copy Webhook URL</span>
            </>
          )}
        </button>
      </div>

      <div className="relative sm:max-w-sm">
        <Search className="apk-text-muted pointer-events-none absolute left-3 top-2.5 h-4 w-4" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search apps or synced GitHub repos..."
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
            className="apk-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            <Plus className="h-3.5 w-3.5" />
            Add First App
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((app) => {
            const depCount = app.releases.filter((r) => r.isDeprecated).length;
            return (
              <div
                key={app.slug}
                className={`apk-card flex flex-col justify-between gap-4 rounded-3xl p-5 ${
                  app.published ? "" : "opacity-75"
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
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/app/${encodeURIComponent(app.slug)}`}
                        className="apk-text-primary truncate text-sm font-black hover:underline"
                      >
                        {app.name}
                      </Link>
                      <span className="apk-badge-latest rounded-md px-2 py-0.5 text-[10px] font-bold">
                        {app.category}
                      </span>
                      {app.githubSync?.enabled && (
                        <span className="apk-badge-live inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold">
                          <RefreshCw className="h-2.5 w-2.5" />
                          Auto-Fetch
                        </span>
                      )}
                      {!app.published && (
                        <span className="apk-badge-deprecated rounded-md px-2 py-0.5 text-[10px] font-bold">
                          Draft
                        </span>
                      )}
                      {app.featured && (
                        <span className="apk-badge-prerelease inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold">
                          <Sparkles className="h-2.5 w-2.5" />
                          Featured
                        </span>
                      )}
                      {depCount > 0 && (
                        <span className="apk-badge-deprecated inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold">
                          <Ban className="h-2.5 w-2.5" />
                          {depCount} Deprecated
                        </span>
                      )}
                    </div>
                    <div className="apk-text-muted font-mono text-[11px]">
                      {app.releases.length} files · {app.totalDownloads} downloads
                    </div>
                    {app.githubSync?.enabled && (
                      <div className="apk-accent-cyan truncate font-mono text-[10px] font-semibold">
                        Repo: {app.githubSync.repo}
                        {app.githubSync.includeKeywords.length > 0
                          ? ` · +[${app.githubSync.includeKeywords.join(",")}]`
                          : ""}
                        {app.githubSync.excludeKeywords.length > 0
                          ? ` · -[${app.githubSync.excludeKeywords.join(",")}]`
                          : ""}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {app.availablePlatforms.map((p) => (
                        <span
                          key={p}
                          className="apk-inset apk-text-secondary inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                        >
                          <span style={{ color: PLATFORM_MAP[p].accent }}>
                            <PlatformIcon platform={p} className="h-3 w-3" />
                          </span>
                          {PLATFORM_MAP[p].shortLabel}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="apk-divider flex flex-wrap items-center justify-end gap-2 border-t pt-3">
                  {app.githubSync?.enabled && (
                    <button
                      type="button"
                      disabled={busySlug === app.slug}
                      onClick={() => void handleSync(app.slug)}
                      className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                    >
                      <RefreshCw
                        className={`apk-accent-cyan h-3 w-3 ${
                          busySlug === app.slug ? "animate-spin" : ""
                        }`}
                      />
                      Sync
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busySlug === app.slug}
                    onClick={() =>
                      void quickToggle(app, { published: !app.published })
                    }
                    className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    {app.published ? (
                      <>
                        <EyeOff className="apk-accent-amber h-3 w-3" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="apk-accent-emerald h-3 w-3" />
                        Publish
                      </>
                    )}
                  </button>
                  <Link
                    href={`/app/${encodeURIComponent(app.slug)}`}
                    className="apk-btn-secondary inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    View
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                  <Link
                    href={`/app/${encodeURIComponent(app.slug)}/edit`}
                    className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
                  >
                    <Edit3 className="apk-accent-emerald h-3.5 w-3.5" />
                    Edit
                  </Link>
                  <button
                    type="button"
                    disabled={busySlug === app.slug}
                    onClick={() => void handleDeleteApp(app)}
                    className="apk-btn-danger inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-45"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
