"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  Github,
  Globe,
  Package,
} from "lucide-react";
import { AppCard } from "@/components/AppCard";
import type { ApkAppDTO, DeveloperOrgDTO } from "@/lib/types";

export default function DeveloperOrganizationPage() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(String(params?.slug || ""));

  const [org, setOrg] = useState<DeveloperOrgDTO | null>(null);
  const [apps, setApps] = useState<ApkAppDTO[]>([]);
  const [stats, setStats] = useState({ appCount: 0, totalDownloads: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/orgs/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Organization not found.");
        if (!active) return;
        setOrg(data.organization);
        setApps(data.apps || []);
        setStats(data.stats || { appCount: 0, totalDownloads: 0 });
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load organization.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="apk-card h-44 animate-pulse rounded-3xl" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="apk-card h-64 animate-pulse rounded-3xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !org) {
    return (
      <div className="apk-card mx-auto mt-12 max-w-md space-y-4 rounded-3xl p-8 text-center">
        <Building2 className="apk-text-muted mx-auto h-10 w-10" />
        <h1 className="apk-text-primary text-lg font-black">
          Organization Not Found
        </h1>
        <p className="apk-text-secondary text-xs">
          {error || "This developer organization does not exist yet."}
        </p>
        <Link
          href="/"
          className="apk-btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to SSE APK
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/"
          className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Store
        </Link>
      </div>

      <section className="apk-hero space-y-5 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
              {org.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={org.logo}
                  alt={org.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Building2 className="h-8 w-8" />
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="apk-text-primary text-2xl font-black tracking-tight">
                  {org.name}
                </h1>
                {org.verified && (
                  <span className="apk-badge-latest inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold">
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Verified Publisher
                  </span>
                )}
              </div>
              <div className="apk-text-muted font-mono text-xs">
                /org/{org.slug}
              </div>
              {org.description && (
                <p className="apk-text-secondary max-w-2xl text-xs leading-relaxed sm:text-sm">
                  {org.description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {org.websiteUrl && (
              <a
                href={org.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                <Globe className="apk-accent-emerald h-3.5 w-3.5" />
                Website
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
            )}
            {org.githubUrl && (
              <a
                href={org.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="apk-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                <Github className="h-3.5 w-3.5" />
                GitHub
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
              <Package className="h-3.5 w-3.5" />
              Published Apps
            </div>
            <div className="apk-text-primary mt-0.5 text-xl font-black">
              {stats.appCount}
            </div>
          </div>
          <div className="apk-inset rounded-2xl px-4 py-3">
            <div className="apk-text-muted flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
              <Download className="h-3.5 w-3.5" />
              Total Downloads
            </div>
            <div className="apk-accent-emerald mt-0.5 text-xl font-black">
              {stats.totalDownloads}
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

      <section className="space-y-3">
        <h2 className="apk-text-primary text-base font-black">
          Apps by {org.name}
        </h2>
        {apps.length === 0 ? (
          <div className="apk-card rounded-3xl p-10 text-center">
            <p className="apk-text-secondary text-xs">
              No approved apps published by this organization yet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {apps.map((app) => (
              <AppCard
                key={app.slug}
                app={app}
                onDownloadStatus={(msg) => {
                  setToast(msg);
                  window.setTimeout(() => setToast(null), 3200);
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
