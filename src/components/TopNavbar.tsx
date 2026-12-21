"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Download,
  History,
  LogIn,
  Menu,
  Moon,
  Package,
  Plus,
  Sun,
  Wrench,
  X,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppLauncher } from "@/components/AppLauncher";
import { PlatformIcon } from "@/components/PlatformIcon";
import { UserAvatarMenu } from "@/components/UserAvatarMenu";
import { useThemeMode } from "@/components/ThemeProvider";
import { PLATFORM_MAP } from "@/lib/platforms";

export function TopNavbar() {
  const pathname = usePathname();
  const { mode, toggleMode } = useThemeMode();
  const { user, loading, detectedOs, osReady } = useApkAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const navLinks = [
    { href: "/", label: "All Downloads", icon: Package },
    ...(user
      ? [{ href: "/downloads", label: "My Downloads", icon: History }]
      : []),
    ...(user?.isAdmin
      ? [
          { href: "/studio", label: "Studio", icon: Wrench },
          { href: "/app/add", label: "Add App", icon: Plus },
        ]
      : []),
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname?.startsWith(href);

  const detectedMeta = PLATFORM_MAP[detectedOs];

  return (
    <header className="apk-nav sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2.5 no-underline"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-600/25">
              <Download className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0 leading-tight">
              <div className="apk-text-primary text-sm font-black tracking-tight">
                SSE APK
              </div>
              <div className="apk-text-muted hidden text-[10px] font-semibold sm:block">
                APK · EXE · IPA · DMG
              </div>
            </div>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1.5 md:flex">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "apk-badge-latest"
                      : "apk-text-secondary hover:bg-emerald-500/10"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {osReady && (
            <span
              title={`Detected OS: ${detectedMeta.label}`}
              className="apk-inset apk-text-primary hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold sm:inline-flex"
            >
              <span style={{ color: detectedMeta.accent }}>
                <PlatformIcon platform={detectedOs} className="h-3.5 w-3.5" />
              </span>
              <span>{detectedMeta.shortLabel}</span>
            </span>
          )}

          <AppLauncher />

          <button
            type="button"
            onClick={toggleMode}
            aria-label={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
            title={`Switch to ${mode === "dark" ? "Light" : "Dark"} mode`}
            className="apk-icon-btn inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold"
          >
            {mode === "dark" ? (
              <>
                <Sun className="h-4 w-4 text-amber-400" />
                <span className="hidden lg:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-indigo-600" />
                <span className="hidden lg:inline">Dark</span>
              </>
            )}
          </button>

          {loading ? (
            <div className="apk-inset h-9 w-9 animate-pulse rounded-full" />
          ) : user ? (
            <UserAvatarMenu />
          ) : (
            <Link
              href={`/sign-in?next=${encodeURIComponent(pathname || "/")}`}
              className="apk-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="apk-icon-btn inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="apk-divider apk-card-solid apk-pop-in border-x-0 border-b border-t px-4 pb-4 pt-3 md:hidden">
          <div className="flex flex-col gap-1.5">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                    active ? "apk-badge-latest" : "apk-inset apk-text-primary"
                  }`}
                >
                  <Icon className="apk-accent-emerald h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
