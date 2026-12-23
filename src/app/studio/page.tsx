"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Webhook,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { PlatformIcon } from "@/components/PlatformIcon";
import { PLATFORM_MAP } from "@/lib/platforms";
import type { ApkAppDTO, ApprovalStatus, DeveloperOrgDTO } from "@/lib/types";

export default function ApkStudioDashboardPage() {
  const { user, loading: authLoading } = useApkAuth();
  const [apps, setApps] = useState<ApkAppDTO[]>([]);
  const [org, setOrg] = useState<DeveloperOrgDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ApprovalStatus>("all");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [origin, setOrigin] = useState("https://sse-stores.vercel.app");

  // Developer Organization setup / edit state
  const [editingOrg, setEditingOrg] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [orgDesc, setOrgDesc] = useState("");
  const [orgWebsite, setOrgWebsite] = useState("");
  const [orgGithub, setOrgGithub] = useState("");
  const [savingOrg, setSavingOrg] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const flash = (msg: string) => {
    setToast(msg);
    setErrorMsg(null);
    window.setTimeout(() => setToast(null), 3800);
  };

  const loadStudio = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/apps", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const d = await res.json();
        setApps((d.apps || []) as ApkAppDTO[]);
        const loadedOrg = (d.organization || null) as DeveloperOrgDTO | null;
        setOrg(loadedOrg);
        if (loadedOrg) {
          setOrgName(loadedOrg.name || "");
          setOrgSlug(loadedOrg.slug || "");
          setOrgDesc(loadedOrg.description || "");
          setOrgWebsite(loadedOrg.websiteUrl || "");
          setOrgGithub(loadedOrg.githubUrl || "");
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  async function handleSaveOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!orgName.trim()) {
      setErrorMsg("Organization name is required.");
      return;
    }
    setSavingOrg(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/studio/organization", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: orgName.trim(),
          slug: orgSlug.trim() || undefined,
          description: orgDesc.trim(),
          websiteUrl: orgWebsite.trim(),
          githubUrl: orgGithub.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not save organization.");
      } else {
        setOrg(data.organization);
        setEditingOrg(false);
        flash(`Saved Developer Organization "${data.organization.name}".`);
        await loadStudio();
      }
    } finally {
      setSavingOrg(false);
    }
  }

  async function handleReview(app: ApkAppDTO, decision: ApprovalStatus) {
    let note = "";
    if (decision === "rejected") {
      const entered = window.prompt(
        `Reason for rejecting "${app.name}" (shown to the developer):`,
        app.approvalNote || ""
      );
      if (entered === null) return;
      note = entered.trim();
    }
    setBusySlug(app.slug);
    try {
      const res = await fetch(
        `/api/admin/apps/${encodeURIComponent(app.slug)}/review`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, note }),
        }
      );
      const j = await res.json();
      if (res.ok) {
        flash(
          decision === "approved"
            ? `Approved "${app.name}" — now live in the store!`
            : `Marked "${app.name}" as ${decision}.`
        );
        await loadStudio();
      } else {
        setErrorMsg(j.error || "Review action failed.");
      }
    } finally {
      setBusySlug(null);
    }
  }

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
        await loadStudio();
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
        await loadStudio();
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
        await loadStudio();
      }
    } finally {
      setBusySlug(null);
    }
  }

  const pendingCount = useMemo(
    () => apps.filter((a) => a.approvalStatus === "pending").length,
    [apps]
  );
  const approvedCount = useMemo(
    () => apps.filter((a) => a.approvalStatus === "approved").length,
    [apps]
  );
  const rejectedCount = useMemo(
    () => apps.filter((a) => a.approvalStatus === "rejected").length,
    [apps]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (statusFilter !== "all" && a.approvalStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.developerName || "").toLowerCase().includes(q) ||
        (a.githubSync?.repo || "").toLowerCase().includes(q)
      );
    });
  }, [apps, query, statusFilter]);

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
  const mustSetupOrg = Boolean(user && !user.isAdmin && !org);

  if (authLoading) {
    return <div className="apk-card h-72 animate-pulse rounded-3xl" />;
  }

  if (!user) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <Lock className="apk-accent-emerald mx-auto h-9 w-9" />
        <h1 className="apk-text-primary text-lg font-black">
          Sign In to Access SSE Studio
        </h1>
        <p className="apk-text-muted text-xs">
          Sign in with your SSE Account to register your Developer Organization
          and publish apps to SSE Store.
        </p>
        <Link
          href="/sign-in?next=%2Fstudio"
          className="apk-btn-primary inline-block rounded-xl px-5 py-2.5 text-xs font-extrabold"
        >
          Sign In with SSE Accounts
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
              {user.isAdmin ? "SSE Admin Publisher Studio" : "SSE Developer Studio"}
            </span>
            <h1 className="apk-text-primary mt-2 text-2xl font-black">
              {user.isAdmin
                ? "Manage Apps, Approvals & Releases"
                : "Publish & Manage Your Apps"}
            </h1>
            <p className="apk-text-secondary mt-1 text-xs">
              {user.isAdmin
                ? "Approve community submissions, manage SSE Developers Labs apps, and sync GitHub Releases."
                : "Submit apps under your Developer Organization. New apps go live once approved by SSE Admins."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user.isAdmin && autoSyncedCount > 0 && (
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
            {!mustSetupOrg && (
              <Link
                href="/app/add"
                className="apk-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-5 py-2.5 text-xs font-extrabold"
              >
                <Plus className="h-4 w-4" />
                Add New App
              </Link>
            )}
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
              Pending Approval
            </div>
            <div className="apk-accent-amber mt-0.5 text-xl font-black">
              {pendingCount}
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

      {errorMsg && (
        <div className="apk-badge-deprecated flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold">
          <XCircle className="h-4 w-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Developer Organization Profile Card (Mandatory for Publishers) */}
      <section className="apk-card space-y-4 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="apk-text-primary text-sm font-black">
                  {org ? org.name : "Set Up Your Developer Organization"}
                </h2>
                {org?.verified && (
                  <span className="apk-badge-latest inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold">
                    <BadgeCheck className="h-3 w-3" />
                    Verified
                  </span>
                )}
              </div>
              <p className="apk-text-secondary mt-0.5 text-xs">
                {org
                  ? `Locked as Developer Name on all your apps · Public page: /org/${org.slug}`
                  : "Before publishing apps in Studio, create your Developer Organization. It is automatically locked as the Developer Name on every app you submit."}
              </p>
            </div>
          </div>

          {org && !editingOrg && (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/org/${encodeURIComponent(org.slug)}`}
                className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
              >
                Public Page
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setEditingOrg(true)}
                className="apk-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Org
              </button>
            </div>
          )}
        </div>

        {(mustSetupOrg || editingOrg) && (
          <form onSubmit={handleSaveOrg} className="apk-divider space-y-3 border-t pt-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="apk-text-secondary font-bold">
                  Organization / Developer Name *
                </span>
                <input
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g., SSE Developers Labs"
                  className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="apk-text-secondary font-bold">
                  Organization Handle (/org/...)
                </span>
                <input
                  value={orgSlug}
                  onChange={(e) => setOrgSlug(e.target.value)}
                  placeholder="auto-generated from name"
                  className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="apk-text-secondary font-bold">Website URL</span>
                <input
                  type="url"
                  value={orgWebsite}
                  onChange={(e) => setOrgWebsite(e.target.value)}
                  placeholder="https://example.com"
                  className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="apk-text-secondary font-bold">GitHub URL</span>
                <input
                  type="url"
                  value={orgGithub}
                  onChange={(e) => setOrgGithub(e.target.value)}
                  placeholder="https://github.com/your-org"
                  className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="apk-text-secondary font-bold">Description</span>
              <textarea
                rows={2}
                value={orgDesc}
                onChange={(e) => setOrgDesc(e.target.value)}
                placeholder="Tell users what your organization builds..."
                className="apk-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={savingOrg}
                className="apk-btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingOrg ? "Saving..." : "Save Organization"}
              </button>
              {org && (
                <button
                  type="button"
                  onClick={() => setEditingOrg(false)}
                  className="apk-btn-secondary cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </section>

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

      {/* Filter Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `All (${apps.length})` },
              { id: "pending", label: `Pending (${pendingCount})` },
              { id: "approved", label: `Approved (${approvedCount})` },
              { id: "rejected", label: `Rejected (${rejectedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                statusFilter === tab.id ? "apk-pill-active" : "apk-pill"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="apk-text-muted pointer-events-none absolute left-3 top-2.5 h-4 w-4" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps, orgs, or repos..."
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
          {!mustSetupOrg && (
            <Link
              href="/app/add"
              className="apk-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
            >
              <Plus className="h-3.5 w-3.5" />
              Add App
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((app) => {
            const depCount = app.releases.filter((r) => r.isDeprecated).length;
            const orgSlugVal = app.organizationSlug || "sse-developers-labs";
            const devNameVal = app.developerName || "SSE Developers Labs";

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

                      {app.approvalStatus === "pending" && (
                        <span className="apk-badge-prerelease inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold">
                          <Clock className="h-2.5 w-2.5" />
                          Pending Review
                        </span>
                      )}
                      {app.approvalStatus === "rejected" && (
                        <span className="apk-badge-deprecated inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold">
                          <XCircle className="h-2.5 w-2.5" />
                          Rejected
                        </span>
                      )}
                      {app.approvalStatus === "approved" && (
                        <span className="apk-badge-latest inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold">
                          <ShieldCheck className="h-2.5 w-2.5" />
                          Approved
                        </span>
                      )}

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

                    <Link
                      href={`/org/${encodeURIComponent(orgSlugVal)}`}
                      className="apk-accent-emerald inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
                    >
                      <Building2 className="h-3 w-3 shrink-0" />
                      {devNameVal}
                    </Link>

                    {app.approvalNote && app.approvalStatus === "rejected" && (
                      <div className="apk-badge-deprecated rounded-xl px-2.5 py-1.5 text-[11px]">
                        Review note: {app.approvalNote}
                      </div>
                    )}

                    <div className="apk-text-muted font-mono text-[11px]">
                      {app.releases.length} files · {app.totalDownloads} downloads
                    </div>
                    {app.githubSync?.enabled && (
                      <div className="apk-accent-cyan truncate font-mono text-[10px] font-semibold">
                        Repo: {app.githubSync.repo}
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
                  {user.isAdmin && app.approvalStatus !== "approved" && (
                    <button
                      type="button"
                      disabled={busySlug === app.slug}
                      onClick={() => void handleReview(app, "approved")}
                      className="apk-btn-primary inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-extrabold"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  )}
                  {user.isAdmin && app.approvalStatus !== "rejected" && (
                    <button
                      type="button"
                      disabled={busySlug === app.slug}
                      onClick={() => void handleReview(app, "rejected")}
                      className="apk-btn-danger inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  )}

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
