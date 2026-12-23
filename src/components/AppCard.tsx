"use client";

import { useMemo } from "react";
import Link from "next/link";
import { AppIconBadge } from "@/components/AppIconBadge";
import { PlatformIcon } from "@/components/PlatformIcon";
import { pickBestReleaseForPlatform } from "@/lib/platforms";
import { formatCount } from "@/lib/detect-os";
import type { ApkAppDTO, PlatformId } from "@/lib/types";

function stripMarkdownPreview(raw: string): string {
  return (raw || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function AppCard({
  app,
  preferredPlatform,
}: {
  app: ApkAppDTO;
  preferredPlatform?: PlatformId | null;
  onDownloadStatus?: (msg: string, isError?: boolean) => void;
}) {
  const latestRelease = useMemo(() => {
    if (preferredPlatform) {
      const match = pickBestReleaseForPlatform(app.releases, preferredPlatform);
      if (match) return match;
    }
    return (
      app.releases.find((r) => r.isLatest && !r.isDeprecated) ||
      app.releases.find((r) => !r.isDeprecated) ||
      app.releases[0] ||
      null
    );
  }, [app.releases, preferredPlatform]);

  const cleanDesc = useMemo(() => {
    const d = stripMarkdownPreview(app.description || "");
    const t = stripMarkdownPreview(app.tagline || "");
    if (!d || d.toLowerCase() === t.toLowerCase()) return "";
    return d;
  }, [app.description, app.tagline]);

  const href = `/app/${encodeURIComponent(app.slug)}${
    preferredPlatform ? `?os=${encodeURIComponent(preferredPlatform)}` : ""
  }`;

  return (
    <Link
      href={href}
      className="apk-store-card group flex flex-col justify-between gap-4 rounded-3xl p-5 no-underline"
    >
      <div className="space-y-3">
        <div className="flex items-center gap-4">
          <AppIconBadge
            name={app.name}
            accent={app.accent}
            icon={app.icon}
            iconSvg={app.iconSvg}
            size="lg"
          />

          <div className="min-w-0 flex-1">
            <h3 className="apk-display apk-text-primary truncate text-[17px] font-semibold">
              {app.name}
            </h3>
            <p className="apk-text-secondary mt-0.5 truncate text-[13px]">
              {app.tagline || app.category}
            </p>
          </div>

          <span className="apk-badge-latest shrink-0 rounded-full px-4 py-1.5 text-[13px] font-bold transition group-hover:brightness-110">
            Get
          </span>
        </div>

        {cleanDesc && (
          <p className="apk-text-secondary line-clamp-2 text-[13px] leading-relaxed">
            {cleanDesc}
          </p>
        )}
      </div>

      <div className="apk-divider flex items-center justify-between gap-2 border-t pt-3.5 text-xs">
        <div className="apk-text-muted flex items-center gap-1.5">
          {latestRelease && (
            <>
              <span className="apk-text-secondary font-mono font-semibold">
                v{latestRelease.version}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>
            {formatCount(app.totalDownloads)} download{app.totalDownloads === 1 ? "" : "s"}
          </span>
        </div>

        <div className="apk-text-muted flex items-center gap-2.5">
          {app.availablePlatforms.slice(0, 5).map((plat) => (
            <PlatformIcon key={plat} platform={plat} className="h-4 w-4" />
          ))}
        </div>
      </div>
    </Link>
  );
}
