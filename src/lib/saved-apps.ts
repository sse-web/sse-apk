"use client";

import { useEffect, useState } from "react";

const KEY = "sse_saved_apps";

/** Apps the visitor saved, kept in this browser only. */
export function useSavedApps() {
  const [saved, setSaved] = useState<string[]>([]);

  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem(KEY) || "[]");
      if (Array.isArray(value)) setSaved(value.filter((v) => typeof v === "string"));
    } catch {
      /* storage unavailable */
    }
  }, []);

  function toggleSaved(slug: string) {
    setSaved((prev) => {
      const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug];
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }

  return { saved, toggleSaved };
}
