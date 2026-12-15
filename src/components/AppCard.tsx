"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Download,
  Lock,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppIconBadge } from "@/components/AppIconBadge";
import { PlatformIcon } from "@/components/PlatformIcon";
import {
  PLATFORM_MAP,
  formatExtLabel,
  pickBestReleaseForPlatform,
} from "@/lib/platforms";
import type { ApkAppDTO, PlatformId } from "@/lib/types";

export function AppCard({
  app,
  preferredPlatform,
  onDownloadStatus,
}: {
  app: ApkAppDTO;
  preferredPlatform?: PlatformId | null;
  onDownloadStatus?: (msg: string, isError?: boolean) => void;
}) {
  const router = useRouter();
  const { user, detectedOs, osReady } = useApkAuth();

  const resolveInitialPlatform = (): PlatformId => {
    if (preferredPlatform && app.availablePlatforms.includes(preferredPlatform)) {
      return preferredPlatform;
    }
    if (osReady && app.availablePlatforms.includes(detectedOs)) {
      return detectedOs;
    }
    return app.availablePlatforms[0] || "android";
  };

  const [selectedPlatform, setSelectedPlatform] = useState<PlatformId>(
    resolveInitialPlatform
  );
  const [selectedEdition, setSelectedEdition] = useState<string>(
    () => app.editions[0] || "Standard"
  );
  const [justStarted, setJustStarted] = useState(false);

  useEffect(() => {
    if (preferredPlatform && app.availablePlatforms.includes(preferredPlatform)) {
      setSelectedPlatform(preferredPlatform);
    } else if (osReady && app.availablePlatforms.includes(detectedOs)) {
      setSelectedPlatform(detectedOs);
    }
  }, [preferredPlatform, osReady, detectedOs, app.availablePlatforms]);

  // Available editions for the currently selected OS
  const editionsForPlatform = useMemo(() => {
    const list = Array.from(
      new Set(
        app.releases
          .filter((r) => r.platform === selectedPlatform)
          .map((r) => r.edition)
          .filter(Boolean)
      )
    );
    return list.sort((a, b) =>
      a === "Standard" ? -1 : b === "Standard" ? 1 : a.localeCompare(b)
    );
  }, [app.releases, selectedPlatform]);

  useEffect(() => {
    if (
      editionsForPlatform.length > 0 &&
      !editionsForPlatform.includes(selectedEdition)
    ) {
      setSelectedEdition(editionsForPlatform[0]);
    }
  }, [editionsForPlatform, selectedEdition]);

  const activeRelease = useMemo(
    () =>
      pickBestReleaseForPlatform(
        app.releases,
        selectedPlatform,
        editionsForPlatform.length > 1 ? selectedEdition : null
      ) ||
      app.releases[0] ||
      null,
    [app.releases, selectedPlatform, editionsForPlatform.length, selectedEdition]
  );

  const selectedMeta = PLATFORM_MAP[selectedPlatform] || PLATFORM_MAP.other;
  const isDetectedMatch = osReady && selectedPlatform === detectedOs;

  function triggerDownloadForPlatform(targetPlatform: PlatformId) {
    const targetRelease = pickBestReleaseForPlatform(
      app.releases,
      targetPlatform,
      editionsForPlatform.length > 1 ? selectedEdition : null
    );
    if (!targetRelease) {
      onDownloadStatus?.(
        `No downloadable file uploaded yet for ${PLATFORM_MAP[targetPlatform].label}.`,
        true
      );
      return;
    }

    if (!user) {
      const nextTarget = `/app/${encodeURIComponent(app.slug)}?os=${encodeURIComponent(
        targetPlatform
      )}&release=${encodeURIComponent(targetRelease.id)}&autoDownload=1`;
      router.push(`/sign-in?next=${encodeURIComponent(nextTarget)}`);
      return;
    }

    const apiUrl = `/api/download?app=${encodeURIComponent(
      app.slug
    )}&release=${encodeURIComponent(targetRelease.id)}&os=${encodeURIComponent(
      targetPlatform
    )}`;
    window.location.assign(apiUrl);

    setJustStarted(true);
    onDownloadStatus?.(
      `Downloading ${app.name}${
        targetRelease.edition !== "Standard" ? ` (${targetRelease.edition})` : ""
      } · ${PLATFORM_MAP[targetPlatform].label} (${formatExtLabel(
        targetRelease.fileFormat
      )})`
    );
    window.setTimeout(() => setJustStarted(false), 2400);
  }

  return (
    <div className="apk-card group flex flex-col justify-between gap-4 rounded-3xl p-5 transition duration-150 hover:-translate-y-0.5 hover:border-emerald-500/50">
      <div className="space-y-3.5">
        <div className="flex items-start gap-3.5">
          <Link href={`/app/${encodeURIComponent(app.slug)}?os=${selectedPlatform}`}>
            <AppIconBadge
              name={app.name}
              accent={app.accent}
              icon={app.icon}
              iconSvg={app.iconSvg}
              size="md"
            />
          </Link>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link
                href={`/app/${encodeURIComponent(app.slug)}?os=${selectedPlatform}`}
                className="apk-text-primary truncate text-base font-black tracking-tight transition group-hover:text-emerald-400"
              >
                {app.name}
              </Link>
              <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                {app.category}
              </span>
              {app.githubSync?.enabled && (
                <span
                  title={`Auto-synced live from ${app.githubSync.repo}`}
                  className="inline-flex items-center gap-0.5 rounded-full bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-cyan-400"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  Live
                </span>
              )}
              {app.featured && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-400">
                  <Sparkles className="h-2.5 w-2.5" />
                  Featured
                </span>
              )}
            </div>
            <p className="apk-text-muted line-clamp-2 text-xs leading-relaxed">
              {app.tagline || app.description}
            </p>
          </div>
        </div>

        {/* Platform Selector Pills */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
            <span className="apk-text-muted">Available Platforms</span>
            {isDetectedMatch && (
              <span className="text-emerald-400">Matches your OS</span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {app.availablePlatforms.map((plat) => {
              const meta = PLATFORM_MAP[plat];
              const isSelected = plat === selectedPlatform;
              const rel = pickBestReleaseForPlatform(app.releases, plat);
              return (
                <button
                  key={plat}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      triggerDownloadForPlatform(plat);
                    } else {
                      setSelectedPlatform(plat);
                    }
                  }}
                  title={
                    isSelected
                      ? `Click again to download for ${meta.label}`
                      : `Switch to ${meta.label} (${
                          rel ? formatExtLabel(rel.fileFormat) : meta.primaryExt
                        })`
                  }
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                    isSelected
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                      : "apk-inset apk-text-secondary hover:border-emerald-500/45 hover:text-emerald-400"
                  }`}
                >
                  <PlatformIcon platform={plat} className="h-3.5 w-3.5 shrink-0" />
                  <span>{meta.shortLabel}</span>
                  {rel && (
                    <span className="font-mono text-[9px] opacity-80">
                      {formatExtLabel(rel.fileFormat)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Multi-Edition Switcher (shown automatically when e.g. Standard + Lite exist!) */}
        {editionsForPlatform.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="apk-text-muted text-[10px] font-bold uppercase">
              Edition:
            </span>
            {editionsForPlatform.map((ed) => (
              <button
                key={ed}
                type="button"
                onClick={() => setSelectedEdition(ed)}
                className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-extrabold transition ${
                  selectedEdition === ed
                    ? "border-cyan-500 bg-cyan-500/15 text-cyan-400"
                    : "apk-inset apk-text-muted hover:text-cyan-400"
                }`}
              >
                {ed}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Primary Download CTA + Details */}
      <div className="apk-divider space-y-2.5 border-t pt-3.5">
        {activeRelease ? (
          <button
            type="button"
            onClick={() => triggerDownloadForPlatform(selectedPlatform)}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition ${
              user
                ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500"
                : "apk-inset apk-text-primary border-emerald-500/40 hover:bg-emerald-600 hover:text-white"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              {justStarted ? (
                <Check className="h-4 w-4 shrink-0" />
              ) : user ? (
                <Download className="h-4 w-4 shrink-0" />
              ) : (
                <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              )}
              <span className="truncate">
                {justStarted
                  ? "Download Started!"
                  : user
                    ? `Download ${
                        editionsForPlatform.length > 1 ? `${selectedEdition} ` : ""
                      }(${selectedMeta.shortLabel} ${formatExtLabel(
                        activeRelease.fileFormat
                      )})`
                    : `Sign in (${selectedMeta.shortLabel} ${formatExtLabel(
                        activeRelease.fileFormat
                      )})`}
              </span>
            </span>
            <span className="shrink-0 rounded-lg bg-black/20 px-2 py-0.5 font-mono text-[10px]">
              v{activeRelease.version}
            </span>
          </button>
        ) : (
          <div className="apk-inset apk-text-muted rounded-2xl px-3.5 py-2.5 text-center text-xs">
            No release files found yet
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="apk-text-muted font-mono">
            {activeRelease ? `${activeRelease.fileSize} · ` : ""}
            {app.totalDownloads} downloads
          </span>
          <Link
            href={`/app/${encodeURIComponent(app.slug)}?os=${selectedPlatform}`}
            className="inline-flex items-center gap-1 font-bold text-emerald-400 hover:underline"
          >
            All Versions &amp; Files
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
