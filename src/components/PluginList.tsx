"use client";

import { useEffect, useState } from "react";
import { useApkAuth } from "@/components/AuthProvider";

interface Plugin { id: string; version: string; size: number; sha256: string; url: string; fileName: string }

/** Companion plugins on an app's page. Renders nothing for apps that have none. */
export function PluginList({ slug }: { slug: string }) {
  const { user } = useApkAuth();
  const [plugins, setPlugins] = useState<Plugin[]>([]);

  useEffect(() => {
    let live = true;
    setPlugins([]);
    fetch(`/api/plugins/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && Array.isArray(d?.plugins)) setPlugins(d.plugins); })
      .catch(() => {});
    return () => { live = false; };
  }, [slug]);

  if (!plugins.length) return null;
  return (
    <section className="apk-card space-y-3 rounded-3xl p-5">
      <h2 className="text-base font-bold">Plugins</h2>
      <p className="text-sm opacity-70">Optional add-ons for the app. Install the app first; a plugin does nothing on its own.</p>
      <ul className="space-y-3">
        {plugins.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{p.fileName}</p>
              <p className="text-xs opacity-70">v{p.version} · {(p.size / 1048576).toFixed(1)} MB</p>
              <p className="truncate font-mono text-[10px] opacity-50">SHA-256 {p.sha256}</p>
            </div>
            <a
              href={user ? p.url : `/sign-in?next=${encodeURIComponent(`/app/${slug}`)}`}
              className="shrink-0 rounded-full border px-4 py-2 text-sm font-semibold"
            >
              {user ? "Download" : "Sign in"}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
