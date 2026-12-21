"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Download,
  History,
  LogIn,
  Sparkles,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { PlatformIcon } from "@/components/PlatformIcon";
import { PLATFORM_MAP, formatExtLabel } from "@/lib/platforms";
import type { DownloadLogDTO } from "@/lib/types";

export default function MyDownloadsPage() {
  const { user, loading: authLoading } = useApkAuth();
  const [history, setHistory] = useState<DownloadLogDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    fetch("/api/downloads/history", {
      cache: "no-store",
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.history)) setHistory(d.history as DownloadLogDTO[]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  if (authLoading) {
    return <div className="apk-card h-64 animate-pulse rounded-3xl" />;
  }

  if (!user) {
    return (
      <div className="apk-hero mx-auto mt-10 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <History className="apk-accent-emerald mx-auto h-10 w-10" />
        <h1 className="apk-text-primary text-xl font-black">My Downloads</h1>
        <p className="apk-text-secondary text-xs leading-relaxed">
          Sign in with your SSE Account to view every APK, EXE, DMG, Linux, and
          IPA file you have downloaded and check for newer versions.
        </p>
        <a
          href="/api/auth/login?next=/downloads"
          className="apk-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-xs font-extrabold"
        >
          <LogIn className="h-4 w-4" />
          Sign In with SSE Accounts
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="apk-hero rounded-3xl p-6 sm:p-8">
        <h1 className="apk-text-primary flex items-center gap-2 text-2xl font-black">
          <History className="apk-accent-emerald h-6 w-6" />
          My Downloads
        </h1>
        <p className="apk-text-secondary mt-1 text-xs sm:text-sm">
          Quick re-downloads and automatic update badges for all files fetched
          with your SSE Account.
        </p>
      </section>

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((n) => (
            <div key={n} className="apk-card h-20 animate-pulse rounded-2xl" />
          ))}
        </div>
      ) : history.length === 0 ? (
        <div className="apk-card rounded-3xl p-10 text-center">
          <Download className="apk-accent-emerald mx-auto h-9 w-9" />
          <div className="apk-text-primary mt-3 text-sm font-extrabold">
            No downloads recorded yet
          </div>
          <p className="apk-text-muted mt-1 text-xs">
            Explore the SSE APK store to download Android, Windows, macOS,
            Linux, or iOS builds.
          </p>
          <Link
            href="/"
            className="apk-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            Browse Apps
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {history.map((item) => {
            const meta = PLATFORM_MAP[item.platform] || PLATFORM_MAP.other;
            return (
              <div
                key={item.id}
                className="apk-card flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/app/${encodeURIComponent(item.appSlug)}?os=${item.platform}`}
                      className="apk-text-primary text-sm font-extrabold hover:underline"
                    >
                      {item.appName}
                    </Link>
                    <span className="apk-inset apk-text-primary inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold">
                      <span style={{ color: meta.accent }}>
                        <PlatformIcon platform={item.platform} className="h-3 w-3" />
                      </span>
                      {meta.shortLabel}
                    </span>
                    <span className="apk-badge-latest rounded-md px-2 py-0.5 font-mono text-[10px] font-bold">
                      v{item.version} · {formatExtLabel(item.fileFormat)}
                    </span>
                    {item.updateAvailable && item.latestVersion && (
                      <span className="apk-badge-prerelease inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold">
                        <Sparkles className="h-2.5 w-2.5" />
                        Update v{item.latestVersion} available
                      </span>
                    )}
                  </div>
                  <div className="apk-text-muted font-mono text-[11px]">
                    {item.fileName} ·{" "}
                    {new Date(item.downloadedAt).toLocaleString()}
                  </div>
                </div>

                <Link
                  href={`/app/${encodeURIComponent(item.appSlug)}?os=${item.platform}`}
                  className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl px-3.5 py-2 text-xs font-bold sm:self-center ${
                    item.updateAvailable ? "apk-btn-primary" : "apk-btn-secondary"
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  {item.updateAvailable ? "Get Update" : "Open Page"}
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
