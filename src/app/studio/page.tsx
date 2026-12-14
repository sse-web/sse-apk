"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Loader2,
  Lock,
  Plus,
  Save,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { CustomSelect } from "@/components/CustomSelect";
import { PlatformIcon } from "@/components/PlatformIcon";
import {
  ALL_ARCHS,
  ALL_FILE_FORMATS,
  PLATFORMS,
  PLATFORM_MAP,
  formatExtLabel,
} from "@/lib/platforms";
import type {
  ApkAppDTO,
  CpuArch,
  FileFormat,
  PlatformId,
} from "@/lib/types";

interface EditableRelease {
  id: string;
  version: string;
  platform: PlatformId;
  fileFormat: FileFormat;
  arch: CpuArch;
  fileName: string;
  fileSize: string;
  sha256: string;
  minOsVersion: string;
  changelog: string;
  isLatest: boolean;
  isPrerelease: boolean;
  downloadCount: number;
  downloadUrl: string;
}

function emptyRelease(platform: PlatformId = "android"): EditableRelease {
  const fmt: FileFormat =
    platform === "windows"
      ? "exe"
      : platform === "macos"
        ? "dmg"
        : platform === "linux"
          ? "appimage"
          : platform === "ios"
            ? "ipa"
            : platform === "android"
              ? "apk"
              : "zip";
  return {
    id: `rel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    version: "1.0.0",
    platform,
    fileFormat: fmt,
    arch: "universal",
    fileName: `app-v1.0.0${formatExtLabel(fmt)}`,
    fileSize: "—",
    sha256: "",
    minOsVersion: "",
    changelog: "",
    isLatest: true,
    isPrerelease: false,
    downloadCount: 0,
    downloadUrl: "",
  };
}

export default function ApkStudioPage() {
  const { user, loading: authLoading } = useApkAuth();
  const [apps, setApps] = useState<ApkAppDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  // App form fields
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("SSE App");
  const [accent, setAccent] = useState("#10b981");
  const [icon, setIcon] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [availablePlatforms, setAvailablePlatforms] = useState<PlatformId[]>([
    "android",
    "windows",
  ]);
  const [releases, setReleases] = useState<EditableRelease[]>([
    emptyRelease("android"),
  ]);
  const [featured, setFeatured] = useState(false);
  const [published, setPublished] = useState(true);

  const [ghImportRepo, setGhImportRepo] = useState("");
  const [importingGh, setImportingGh] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  function openCreateForm() {
    setEditingSlug(null);
    setName("");
    setSlug("");
    setTagline("");
    setDescription("");
    setCategory("SSE App");
    setAccent("#10b981");
    setIcon("");
    setWebsiteUrl("");
    setGithubUrl("");
    setAvailablePlatforms(["android", "windows"]);
    setReleases([emptyRelease("android")]);
    setFeatured(false);
    setPublished(true);
    setGhImportRepo("");
    setError(null);
    setFormOpen(true);
  }

  function openEditForm(app: ApkAppDTO) {
    setEditingSlug(app.slug);
    setName(app.name);
    setSlug(app.slug);
    setTagline(app.tagline || "");
    setDescription(app.description || "");
    setCategory(app.category || "SSE App");
    setAccent(app.accent || "#10b981");
    setIcon(app.icon || "");
    setWebsiteUrl(app.websiteUrl || "");
    setGithubUrl(app.githubUrl || "");
    setAvailablePlatforms(
      app.availablePlatforms.length > 0 ? app.availablePlatforms : ["android"]
    );
    setReleases(
      app.releases.map((r) => ({
        id: r.id,
        version: r.version,
        platform: r.platform,
        fileFormat: r.fileFormat,
        arch: r.arch,
        fileName: r.fileName,
        fileSize: r.fileSize,
        sha256: r.sha256 || "",
        minOsVersion: r.minOsVersion || "",
        changelog: r.changelog || "",
        isLatest: r.isLatest,
        isPrerelease: r.isPrerelease,
        downloadCount: r.downloadCount,
        downloadUrl: r.downloadUrl || "",
      }))
    );
    setFeatured(app.featured);
    setPublished(app.published);
    setGhImportRepo(app.githubUrl || "");
    setError(null);
    setFormOpen(true);
  }

  function toggleSupportedPlatform(plat: PlatformId) {
    setAvailablePlatforms((prev) =>
      prev.includes(plat) ? prev.filter((p) => p !== plat) : [...prev, plat]
    );
  }

  function updateRelease(idx: number, patch: Partial<EditableRelease>) {
    setReleases((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  }

  async function handleImportGitHubRelease() {
    const repo = (ghImportRepo || githubUrl).trim();
    if (!repo) {
      setError("Enter a GitHub owner/repo or URL to import release assets.");
      return;
    }
    setImportingGh(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/github-release?repo=${encodeURIComponent(repo)}`,
        { cache: "no-store", credentials: "include" }
      );
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not fetch GitHub release.");
        return;
      }
      const imported = (j.builds || []) as EditableRelease[];
      if (imported.length === 0) {
        setError("No downloadable asset files found on the latest GitHub release.");
        return;
      }
      setReleases((prev) => [
        ...imported.map((b) => ({
          ...b,
          sha256: b.sha256 || "",
          minOsVersion: b.minOsVersion || "",
        })),
        ...prev.filter((r) => Boolean(r.downloadUrl.trim())),
      ]);
      const plats = Array.from(
        new Set([...availablePlatforms, ...imported.map((b) => b.platform)])
      );
      setAvailablePlatforms(plats);
      flash(`Imported ${imported.length} release file(s) from v${j.version}!`);
    } catch {
      setError("Network error contacting GitHub importer.");
    } finally {
      setImportingGh(false);
    }
  }

  async function handleSaveApp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const cleanedReleases = releases.filter((r) => r.downloadUrl.trim());
      const res = await fetch("/api/admin/apps", {
        method: editingSlug ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: editingSlug || slug.trim() || undefined,
          name: name.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          category: category.trim() || "SSE App",
          accent,
          icon: icon.trim(),
          websiteUrl: websiteUrl.trim(),
          githubUrl: githubUrl.trim(),
          availablePlatforms,
          releases: cleanedReleases,
          featured,
          published,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not save app.");
        return;
      }
      flash(editingSlug ? `Updated "${name.trim()}".` : `Published "${name.trim()}".`);
      setFormOpen(false);
      await loadApps();
    } catch {
      setError("Network error while saving app.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteApp(app: ApkAppDTO) {
    if (!confirm(`Delete "${app.name}" and all its release links?`)) return;
    const res = await fetch(
      `/api/admin/apps?slug=${encodeURIComponent(app.slug)}`,
      { method: "DELETE", credentials: "include" }
    );
    if (res.ok) {
      flash(`Deleted "${app.name}".`);
      await loadApps();
    }
  }

  const platformSelectOptions = useMemo(
    () => PLATFORMS.map((p) => ({ value: p.id, label: p.label })),
    []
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
      <section className="apk-hero flex flex-col justify-between gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:p-8">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-400">
            <Wrench className="h-3 w-3" />
            SSE APK Publisher Studio
          </span>
          <h1 className="apk-text-primary mt-2 text-2xl font-black">
            Manage Apps &amp; Multi-OS Releases ({apps.length})
          </h1>
          <p className="apk-text-secondary mt-1 text-xs">
            Configure supported OS platforms (Windows, macOS, Linux, Android,
            iOS) and upload or import downloadable release links.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 sm:self-center"
        >
          <Plus className="h-4 w-4" />
          Add New App
        </button>
      </section>

      {toast && (
        <div className="apk-card flex items-center gap-2 rounded-2xl border-emerald-500/40 px-4 py-3 text-xs font-bold text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Create / Edit App Form */}
      {formOpen && (
        <form
          onSubmit={handleSaveApp}
          className="apk-card space-y-5 rounded-3xl border-emerald-500/35 p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="apk-text-primary text-base font-black">
              {editingSlug ? `Edit App · ${name}` : "Publish New App"}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="apk-icon-btn inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-semibold text-rose-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                App Name *
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. SSE Vault"
                className="apk-input w-full rounded-xl px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                Slug {editingSlug ? "(locked)" : "(auto if blank)"}
              </label>
              <input
                disabled={Boolean(editingSlug)}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="sse-vault"
                className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs disabled:opacity-55"
              />
            </div>
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                Category / Tag
              </label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Security, Study, Utility"
                className="apk-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                Short Tagline
              </label>
              <input
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="One-line summary shown on cards..."
                className="apk-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="apk-text-secondary mb-1 block text-xs font-bold">
                  Icon URL (optional)
                </label>
                <input
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  placeholder="https://.../icon.png"
                  className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="apk-text-secondary mb-1 block text-xs font-bold">
                  Accent Color
                </label>
                <input
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  placeholder="#10b981"
                  className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="apk-text-secondary mb-1 block text-xs font-bold">
              Full Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what this app does..."
              className="apk-input w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                Website URL (optional)
              </label>
              <input
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://..."
                className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="apk-text-secondary mb-1 block text-xs font-bold">
                GitHub Repo URL (optional)
              </label>
              <input
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/owner/repo"
                className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
              />
            </div>
          </div>

          {/* Multi-Select Available Platforms */}
          <div className="space-y-2">
            <label className="apk-text-secondary block text-xs font-bold">
              Supported Platforms (Select Multiple)
            </label>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p) => {
                const active = availablePlatforms.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleSupportedPlatform(p.id)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "border-emerald-500 bg-emerald-500/18 text-emerald-400"
                        : "apk-inset apk-text-secondary"
                    }`}
                  >
                    <PlatformIcon platform={p.id} className="h-3.5 w-3.5" />
                    <span>{p.label}</span>
                    {active && <Check className="h-3 w-3" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1-Click GitHub Releases Auto-Importer */}
          <div className="apk-inset space-y-2 rounded-2xl p-4">
            <div className="apk-text-primary text-xs font-extrabold">
              Quick Import from GitHub Releases (Optional)
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                value={ghImportRepo}
                onChange={(e) => setGhImportRepo(e.target.value)}
                placeholder="owner/repo (e.g. sse-web/sse-vault)"
                className="apk-input flex-1 rounded-xl px-3 py-2 font-mono text-xs"
              />
              <button
                type="button"
                disabled={importingGh}
                onClick={() => void handleImportGitHubRelease()}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-500 disabled:opacity-45"
              >
                {importingGh ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Import Latest Assets
              </button>
            </div>
          </div>

          {/* Release Files Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="apk-text-primary text-xs font-extrabold uppercase tracking-wider">
                Downloadable Files &amp; Builds ({releases.length})
              </div>
              <button
                type="button"
                onClick={() =>
                  setReleases((prev) => [
                    ...prev,
                    emptyRelease(availablePlatforms[0] || "android"),
                  ])
                }
                className="apk-inset apk-text-primary inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold hover:border-emerald-500"
              >
                <Plus className="h-3.5 w-3.5 text-emerald-400" />
                Add File Build
              </button>
            </div>

            <div className="space-y-3">
              {releases.map((rel, idx) => (
                <div
                  key={rel.id}
                  className="apk-inset space-y-3 rounded-2xl p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="apk-text-primary text-xs font-extrabold">
                      File #{idx + 1} · {PLATFORM_MAP[rel.platform].label} (
                      {formatExtLabel(rel.fileFormat)})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setReleases((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="cursor-pointer rounded-lg p-1 text-rose-400 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                    <div>
                      <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                        OS Platform
                      </label>
                      <CustomSelect
                        value={rel.platform}
                        onChange={(v) =>
                          updateRelease(idx, { platform: v as PlatformId })
                        }
                        options={platformSelectOptions}
                      />
                    </div>
                    <div>
                      <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                        File Format
                      </label>
                      <CustomSelect
                        value={rel.fileFormat}
                        onChange={(v) =>
                          updateRelease(idx, { fileFormat: v as FileFormat })
                        }
                        options={ALL_FILE_FORMATS}
                      />
                    </div>
                    <div>
                      <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                        Architecture
                      </label>
                      <CustomSelect
                        value={rel.arch}
                        onChange={(v) =>
                          updateRelease(idx, { arch: v as CpuArch })
                        }
                        options={ALL_ARCHS}
                      />
                    </div>
                    <div>
                      <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                        Version *
                      </label>
                      <input
                        required
                        value={rel.version}
                        onChange={(e) =>
                          updateRelease(idx, { version: e.target.value })
                        }
                        placeholder="1.0.0"
                        className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                        File Name *
                      </label>
                      <input
                        required
                        value={rel.fileName}
                        onChange={(e) =>
                          updateRelease(idx, { fileName: e.target.value })
                        }
                        placeholder="sse-vault-v2.4.0.apk"
                        className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                        File Size
                      </label>
                      <input
                        value={rel.fileSize}
                        onChange={(e) =>
                          updateRelease(idx, { fileSize: e.target.value })
                        }
                        placeholder="42.5 MB"
                        className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                        Min OS Version
                      </label>
                      <input
                        value={rel.minOsVersion}
                        onChange={(e) =>
                          updateRelease(idx, { minOsVersion: e.target.value })
                        }
                        placeholder="Windows 10+ / Android 10+"
                        className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="apk-text-muted mb-1 block text-[10px] font-bold uppercase">
                      Direct Download URL * (Hidden until user signs in)
                    </label>
                    <input
                      required
                      type="url"
                      value={rel.downloadUrl}
                      onChange={(e) =>
                        updateRelease(idx, { downloadUrl: e.target.value })
                      }
                      placeholder="https://github.com/.../releases/download/v1.0.0/app.apk"
                      className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      value={rel.sha256}
                      onChange={(e) =>
                        updateRelease(idx, { sha256: e.target.value })
                      }
                      placeholder="Optional SHA-256 checksum"
                      className="apk-input w-full rounded-xl px-3 py-2 font-mono text-xs"
                    />
                    <input
                      value={rel.changelog}
                      onChange={(e) =>
                        updateRelease(idx, { changelog: e.target.value })
                      }
                      placeholder="Brief changelog / release notes..."
                      className="apk-input w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
              <label className="apk-text-secondary flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                Published on Storefront
              </label>
              <label className="apk-text-secondary flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="h-4 w-4 accent-amber-500"
                />
                Featured App
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="apk-inset apk-text-secondary cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-45"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {editingSlug ? "Save Changes" : "Publish App"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Existing Apps List */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((n) => (
            <div key={n} className="apk-card h-36 animate-pulse rounded-3xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {apps.map((app) => (
            <div
              key={app.slug}
              className="apk-card flex flex-col justify-between gap-4 rounded-3xl p-5"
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
                    <span className="apk-text-primary truncate text-sm font-black">
                      {app.name}
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                      {app.category}
                    </span>
                    {!app.published && (
                      <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-400">
                        Draft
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

              <div className="apk-divider flex items-center justify-end gap-2 border-t pt-3">
                <button
                  type="button"
                  onClick={() => openEditForm(app)}
                  className="apk-inset apk-text-primary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold hover:border-emerald-500"
                >
                  <Edit3 className="h-3.5 w-3.5 text-emerald-400" />
                  Edit &amp; Files
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteApp(app)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/20"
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
