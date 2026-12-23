import { NextResponse } from "next/server";
import { getAccountsBaseUrl } from "@/lib/auth";
import { sanitizeInlineSvg } from "@/lib/apps-store";
import type { LauncherAppItem } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FALLBACK_LAUNCHER_APPS: LauncherAppItem[] = [
  {
    id: "sse-accounts",
    name: "SSE Accounts",
    href: "https://sse-account.vercel.app",
    domain: "sse-account.vercel.app",
    badge: "SSO",
    accent: "#10b981",
    icon: null,
    iconSvg: null,
  },
  {
    id: "sse-gitbox",
    name: "SSE GitBox",
    href: "https://sse-gitbox.vercel.app",
    domain: "sse-gitbox.vercel.app",
    badge: "GitHub",
    accent: "#3b82f6",
    icon: null,
    iconSvg: null,
  },
  {
    id: "sse-kanban",
    name: "SSE Kanban",
    href: "https://sse-kanban.vercel.app",
    domain: "sse-kanban.vercel.app",
    badge: "Boards",
    accent: "#00a76f",
    icon: null,
    iconSvg: null,
  },
  {
    id: "sse-support",
    name: "SSE Support",
    href: "https://sse-support.vercel.app",
    domain: "sse-support.vercel.app",
    badge: "Help",
    accent: "#f59e0b",
    icon: null,
    iconSvg: null,
  },
];

export async function GET() {
  const accountsUrl = getAccountsBaseUrl();
  try {
    const res = await fetch(`${accountsUrl}/api/apps`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const j = (await res.json()) as {
        launcherApps?: Array<Record<string, unknown>>;
        apps?: Array<Record<string, unknown>>;
      };
      const rawList =
        Array.isArray(j.launcherApps) && j.launcherApps.length > 0
          ? j.launcherApps
          : Array.isArray(j.apps)
            ? j.apps.slice(0, 6)
            : [];
      const apps: LauncherAppItem[] = rawList
        .filter((a) => typeof a.href === "string" && /^https?:\/\//i.test(a.href))
        .map((a) => ({
          id: String(a.slug || a.id || a.name),
          name: String(a.name || "SSE App"),
          href: String(a.href),
          domain: String(a.domain || ""),
          badge: String(a.badge || "SSE App"),
          accent:
            typeof a.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(a.accent)
              ? a.accent
              : "#10b981",
          icon:
            typeof a.icon === "string" && /^https?:\/\//i.test(a.icon)
              ? a.icon
              : null,
          iconSvg: sanitizeInlineSvg(a.iconSvg),
        }));
      if (apps.length > 0) {
        return NextResponse.json(
          { apps, accountsUrl, directoryUrl: `${accountsUrl}/apps` },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
    }
  } catch {
    /* fall back */
  }
  return NextResponse.json(
    {
      apps: FALLBACK_LAUNCHER_APPS,
      accountsUrl,
      directoryUrl: `${accountsUrl}/apps`,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
