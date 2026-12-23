"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AppIconBadge } from "@/components/AppIconBadge";
import type { ApkAppDTO } from "@/lib/types";

const SPEED = 35; // pixels per second

/** Endless, continuously moving row of featured apps. Pauses on hover, touch and focus. */
export function FeaturedMarquee({ apps }: { apps: ApkAppDTO[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const [copies, setCopies] = useState(2);

  useEffect(() => {
    const el = scroller.current;
    const first = group.current;
    if (!el || !first) return;

    // Enough copies to fill the row, plus one to loop into.
    const measure = () => {
      if (first.offsetWidth) setCopies(Math.ceil(el.clientWidth / first.offsetWidth) + 1);
    };
    measure();
    window.addEventListener("resize", measure);

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last = performance.now();
    let pos = el.scrollLeft;
    const tick = (now: number) => {
      const dt = Math.min(now - last, 64) / 1000;
      last = now;
      if (paused.current || still) {
        pos = el.scrollLeft;
      } else {
        pos += SPEED * dt;
        if (first.offsetWidth && pos >= first.offsetWidth) pos -= first.offsetWidth;
        el.scrollLeft = pos;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
    };
  }, [apps]);

  const pause = () => {
    paused.current = true;
  };
  const resume = () => {
    paused.current = false;
  };

  return (
    <section aria-label="Featured apps" className="space-y-3">
      <h2 className="apk-display apk-text-primary text-xl font-semibold sm:text-2xl">Featured apps</h2>
      <div
        ref={scroller}
        onMouseEnter={pause}
        onMouseLeave={resume}
        onTouchStart={pause}
        onTouchEnd={resume}
        onTouchCancel={resume}
        onFocus={pause}
        onBlur={resume}
        className="-mx-4 flex overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {Array.from({ length: copies }, (_, copy) => (
          <div
            key={copy}
            ref={copy === 0 ? group : undefined}
            aria-hidden={copy > 0}
            className="flex shrink-0 gap-3 pr-3"
          >
            {apps.map((app) => (
              <Link
                key={app.slug}
                href={`/app/${encodeURIComponent(app.slug)}`}
                tabIndex={copy > 0 ? -1 : undefined}
                className="apk-store-card flex w-72 shrink-0 items-center gap-3.5 rounded-3xl p-4 no-underline"
              >
                <AppIconBadge name={app.name} accent={app.accent} icon={app.icon} iconSvg={app.iconSvg} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="apk-text-primary block truncate text-[15px] font-semibold">{app.name}</span>
                  <span className="apk-text-muted block truncate text-xs">{app.tagline || app.category}</span>
                </span>
                <span className="apk-badge-latest shrink-0 rounded-full px-3 py-1 text-xs font-bold">Get</span>
              </Link>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
