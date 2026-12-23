"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Box,
  Download,
  LogIn,
  Moon,
  Plus,
  Shield,
  Store,
  Sun,
} from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";
import { AppLauncher } from "@/components/AppLauncher";
import { UserAvatarMenu } from "@/components/UserAvatarMenu";
import { useThemeMode } from "@/components/ThemeProvider";

export function TopNavbar() {
  const pathname = usePathname();
  const { mode, toggleMode } = useThemeMode();
  const { user, loading } = useApkAuth();

  const navLinks = [
    { href: "/", label: "Store", icon: Store },
    { href: "/downloads", label: "Downloads", icon: Download },
    ...(user
      ? [
          { href: "/studio", label: "Studio", icon: Shield },
          { href: "/app/add", label: "Add App", icon: Plus },
        ]
      : []),
  ];

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/" || pathname?.startsWith("/org/")
      : pathname?.startsWith(href);

  return (
    <header className="apk-nav sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-5">
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2.5 no-underline"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-600/40">
              <Box className="h-5 w-5" />
            </span>
            <span className="apk-text-primary apk-display text-base font-bold">
              SSE Store
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition ${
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
          <button
            type="button"
            onClick={toggleMode}
            aria-label={`Switch to ${mode === "dark" ? "light" : "dark"} mode`}
            title={`Switch to ${mode === "dark" ? "Light" : "Dark"} mode`}
            className="apk-icon-btn inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl"
          >
            {mode === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" />
            )}
          </button>

          <AppLauncher />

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
        </div>
      </div>
    </header>
  );
}
