"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Check, Copy, Download, ShieldCheck, Smartphone } from "lucide-react";
import { AppIconBadge } from "@/components/AppIconBadge";
import { PlatformIcon } from "@/components/PlatformIcon";
import { PLATFORM_MAP, PLATFORMS, formatExtLabel, pickBestReleaseForPlatform } from "@/lib/platforms";
import { detectPlatform, formatCount, shortHash } from "@/lib/detect-os";
import type { ApkAppDTO, PlatformId } from "@/lib/types";

function formatUpdated(iso: string | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const days = Math.floor((Date.now() - t) / 86_400_000);
  if (days <= 0) return "Updated today";
  if (days === 1) return "Updated yesterday";
  if (days < 30) return `Updated ${days} days ago`;
  return `Updated ${new Date(iso).toLocaleDateString(undefined, { month: "short", year: "numeric" })}`;
}

export function FeaturedHero({ app }: { app: ApkAppDTO }) {
  const [detected, setDetected] = useState<PlatformId | null>(null);
  const [chosen, setChosen] = useState<PlatformId | null>(null);
  const [copied, setCopied] = useState(false);
  const [qrSvg, setQrSvg] = useState("");

  useEffect(() => {
    setDetected(detectPlatform());
  }, []);

  const platforms = useMemo(
    () => PLATFORMS.filter((p) => app.availablePlatforms.includes(p.id)),
    [app.availablePlatforms]
  );

  const active: PlatformId | null = useMemo(() => {
    if (chosen && app.availablePlatforms.includes(chosen)) return chosen;
    if (detected && app.availablePlatforms.includes(detected)) return detected;
    return app.availablePlatforms[0] ?? null;
  }, [chosen, detected, app.availablePlatforms]);

  const release = useMemo(
    () => (active ? pickBestReleaseForPlatform(app.releases, active) : null),
    [app.releases, active]
  );

  // Phone hand-off: prefer the Android build, then iOS.
  const mobilePlatform: PlatformId | null = app.availablePlatforms.includes("android")
    ? "android"
    : app.availablePlatforms.includes("ios")
      ? "ios"
      : null;
  const mobileRelease = useMemo(
    () => (mobilePlatform ? pickBestReleaseForPlatform(app.releases, mobilePlatform) : null),
    [app.releases, mobilePlatform]
  );

  useEffect(() => {
    if (!mobileRelease || !mobilePlatform) {
      setQrSvg("");
      return;
    }
    let live = true;
    const url = `${window.location.origin}/app/${encodeURIComponent(app.slug)}?os=${mobilePlatform}&release=${encodeURIComponent(mobileRelease.id)}&autoDownload=1`;
    void QRCode.toString(url, {
      type: "svg",
      margin: 0,
      width: 220,
      color: { dark: "#0a0e17", light: "#ffffff" },
    })
      .then((svg) => live && setQrSvg(svg))
      .catch(() => live && setQrSvg(""));
    return () => {
      live = false;
    };
  }, [app.slug, mobileRelease, mobilePlatform]);

  async function copyHash() {
    if (!release?.sha256) return;
    try {
      await navigator.clipboard.writeText(release.sha256);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }

  const meta = active ? PLATFORM_MAP[active] : null;
  const href = release && active
    ? `/api/download?app=${encodeURIComponent(app.slug)}&release=${encodeURIComponent(release.id)}&os=${encodeURIComponent(active)}`
    : `/app/${encodeURIComponent(app.slug)}`;
  const updated = formatUpdated(release?.createdAt);
  const showQr = Boolean(qrSvg && mobileRelease && mobilePlatform);

  return (
    <section
      aria-label={`Featured: ${app.name}`}
      className={`grid gap-8 lg:gap-14 ${showQr ? "lg:grid-cols-[1fr_360px]" : ""}`}
    >
      <div className="min-w-0">
        <div className="apk-text-secondary inline-flex items-center gap-2 text-xs font-semibold sm:text-[13px]">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Featured this week
        </div>

        <div className="mt-4 flex items-center gap-4 sm:mt-5 sm:gap-6">
          <AppIconBadge
            name={app.name}
            accent={app.accent}
            icon={app.icon}
            iconSvg={app.iconSvg}
            size="xl"
          />
          <div className="min-w-0">
            <h1 className="apk-display apk-text-primary truncate text-3xl font-bold leading-none sm:text-5xl lg:text-6xl">
              {app.name}
            </h1>
            <p className="apk-text-secondary mt-2 text-[13px] sm:hidden">
              {app.category}
            </p>
          </div>
        </div>

        <p className="apk-text-secondary mt-5 max-w-xl text-[15px] leading-relaxed sm:mt-6 sm:text-lg">
          {app.tagline || app.description}
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center">
          <a
            href={href}
            className="apk-btn-hero inline-flex h-14 items-center justify-center gap-3 rounded-2xl px-7 text-base font-bold no-underline sm:h-[60px]"
          >
            {active ? <PlatformIcon platform={active} className="h-5 w-5" /> : <Download className="h-5 w-5" />}
            <span className="text-left leading-tight">
              {meta ? `Download for ${meta.label}` : "View app"}
              {release && (
                <span className="block text-xs font-medium opacity-70">
                  v{release.version} · {formatExtLabel(release.fileFormat)}
                  {release.fileSize ? ` · ${release.fileSize}` : ""}
                </span>
              )}
            </span>
          </a>
          <Link
            href={`/app/${encodeURIComponent(app.slug)}`}
            className="apk-btn-secondary inline-flex h-14 items-center justify-center rounded-2xl px-6 text-sm font-bold no-underline sm:h-[60px]"
          >
            Details and release notes
          </Link>
        </div>

        {platforms.length > 1 && (
          <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-1">
            <span className="apk-text-muted mr-1 shrink-0 text-xs">Also for</span>
            {platforms.map((p) => {
              const on = p.id === active;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setChosen(p.id)}
                  aria-pressed={on}
                  className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-[10px] px-3.5 text-[13px] font-medium ${
                    on ? "apk-chip apk-chip-on" : "apk-chip"
                  }`}
                >
                  <PlatformIcon platform={p.id} className="h-4 w-4" />
                  {p.shortLabel}
                  {detected === p.id && (
                    <em className="apk-brass text-[11px] not-italic">Your device</em>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <dl className="apk-divider mt-7 flex flex-wrap gap-x-8 gap-y-4 border-t pt-5 text-[13px]">
          {release?.sha256 ? (
            <div className="flex items-center gap-3">
              <span className="apk-seal inline-flex h-9 w-9 items-center justify-center rounded-full">
                <ShieldCheck className="h-[18px] w-[18px]" />
              </span>
              <div>
                <dt className="apk-text-primary text-sm font-semibold">Verified build</dt>
                <dd className="apk-text-muted flex items-center gap-1.5">
                  <span className="font-mono">SHA-256 {shortHash(release.sha256)}</span>
                  <button
                    type="button"
                    onClick={copyHash}
                    aria-label="Copy SHA-256 checksum"
                    className="apk-text-secondary cursor-pointer rounded p-0.5 hover:opacity-80"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </dd>
              </div>
            </div>
          ) : release?.source === "github" ? (
            <div className="flex items-center gap-3">
              <span className="apk-seal inline-flex h-9 w-9 items-center justify-center rounded-full">
                <ShieldCheck className="h-[18px] w-[18px]" />
              </span>
              <div>
                <dt className="apk-text-primary text-sm font-semibold">Official release</dt>
                <dd className="apk-text-muted">Fetched live from GitHub</dd>
              </div>
            </div>
          ) : null}
          <div>
            <dt className="apk-text-primary text-sm font-semibold">
              {formatCount(app.totalDownloads)} download{app.totalDownloads === 1 ? "" : "s"}
            </dt>
            {updated && <dd className="apk-text-muted">{updated}</dd>}
          </div>
        </dl>
      </div>

      {showQr && mobileRelease && mobilePlatform && (
        <aside className="apk-handoff hidden self-start rounded-3xl p-6 lg:block">
          <h2 className="apk-display apk-text-primary text-xl font-semibold">
            Send it to your phone
          </h2>
          <p className="apk-text-secondary mt-1.5 text-sm leading-relaxed">
            Scan with your camera to get the {PLATFORM_MAP[mobilePlatform].label} build without moving any files.
          </p>
          <div
            className="mx-auto my-5 flex h-[216px] w-[216px] items-center justify-center rounded-2xl bg-white p-3.5 [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
            role="img"
            aria-label={`QR code to download ${app.name} for ${PLATFORM_MAP[mobilePlatform].label}`}
          />
          <dl className="apk-divider divide-y text-[13px] [&>div]:flex [&>div]:justify-between [&>div]:py-2.5 [&>div]:border-[var(--apk-border)]">
            <div className="apk-divider border-t">
              <dt className="apk-text-muted flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5" /> Build
              </dt>
              <dd className="apk-text-secondary">
                {PLATFORM_MAP[mobilePlatform].label} · {formatExtLabel(mobileRelease.fileFormat)}
              </dd>
            </div>
            <div>
              <dt className="apk-text-muted">Version</dt>
              <dd className="apk-text-secondary font-mono">v{mobileRelease.version}</dd>
            </div>
            {mobileRelease.fileSize && (
              <div>
                <dt className="apk-text-muted">Size</dt>
                <dd className="apk-text-secondary">{mobileRelease.fileSize}</dd>
              </div>
            )}
          </dl>
        </aside>
      )}
    </section>
  );
}
