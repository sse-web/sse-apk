"use client";

import { useEffect, useState } from "react";

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || "AP";
}

export function AppIconBadge({
  name,
  accent,
  icon,
  iconSvg,
  size = "md",
}: {
  name: string;
  accent: string;
  icon: string | null;
  iconSvg: string | null;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [icon]);

  const dims =
    size === "sm"
      ? "h-9 w-9 rounded-xl p-1.5 text-xs"
      : size === "xl"
        ? "h-20 w-20 rounded-[22px] p-4 text-2xl sm:h-24 sm:w-24 sm:rounded-[26px] sm:p-5"
        : size === "lg"
          ? "h-14 w-14 rounded-2xl p-3 text-base"
          : "h-11 w-11 rounded-2xl p-2 text-xs";

  const imgDims =
    size === "sm"
      ? "h-9 w-9 rounded-xl p-1"
      : size === "xl"
        ? "h-20 w-20 rounded-[22px] p-2 sm:h-24 sm:w-24 sm:rounded-[26px]"
        : size === "lg"
          ? "h-14 w-14 rounded-2xl p-1.5"
          : "h-11 w-11 rounded-2xl p-1";

  if (icon && !imgFailed) {
    return (
      <span
        className={`apk-app-tile inline-flex shrink-0 items-center justify-center overflow-hidden ${imgDims}`}
        style={{
          backgroundColor: `${accent}16`,
          border: `1px solid ${accent}38`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={icon}
          alt={name}
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-lg object-contain"
        />
      </span>
    );
  }

  if (iconSvg) {
    return (
      <span
        className={`apk-app-tile inline-flex shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full ${dims}`}
        style={{
          backgroundColor: `${accent}1c`,
          color: accent,
          border: `1px solid ${accent}40`,
        }}
        dangerouslySetInnerHTML={{ __html: iconSvg }}
      />
    );
  }

  return (
    <span
      className={`apk-app-tile inline-flex shrink-0 items-center justify-center font-black tracking-tight ${dims}`}
      style={{
        backgroundColor: `${accent}1e`,
        color: accent,
        border: `1px solid ${accent}45`,
      }}
    >
      {initials(name)}
    </span>
  );
}
