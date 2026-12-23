"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, Shield, Store } from "lucide-react";
import { useApkAuth } from "@/components/AuthProvider";

export function BottomNav() {
  const pathname = usePathname();
  const { user } = useApkAuth();

  const items = [
    {
      href: "/",
      label: "Store",
      icon: Store,
      active: pathname === "/" || pathname?.startsWith("/app/") || pathname?.startsWith("/org/"),
    },
    {
      href: "/downloads",
      label: "Downloads",
      icon: Download,
      active: pathname?.startsWith("/downloads"),
    },
    ...(user
      ? [
          {
            href: "/studio",
            label: "Studio",
            icon: Shield,
            active: pathname?.startsWith("/studio") || pathname?.startsWith("/app/add"),
          },
        ]
      : []),
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="apk-nav fixed bottom-0 left-0 right-0 z-40 border-b-0 border-t md:hidden"
    >
      <div
        className={`mx-auto grid h-[68px] max-w-lg ${
          items.length === 3 ? "grid-cols-3" : "grid-cols-2"
        }`}
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                item.active ? "apk-accent-emerald" : "apk-text-muted"
              }`}
            >
              <span
                className={`inline-flex h-7 w-14 items-center justify-center rounded-full transition ${
                  item.active ? "apk-tab-pill-on" : ""
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
