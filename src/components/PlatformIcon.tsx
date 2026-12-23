import { Package, Smartphone, Terminal } from "lucide-react";
import type { PlatformId } from "@/lib/types";

export function PlatformIcon({
  platform,
  className = "h-4 w-4",
}: {
  platform: PlatformId;
  className?: string;
}) {
  if (platform === "windows") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M3 5.55 10.67 4.5v7.05H3V5.55Zm8.58-1.18L21 3v8.55h-9.42V4.37ZM3 12.45h7.67v7.05L3 18.45v-6Zm8.58 0H21V21l-9.42-1.37v-7.18Z" />
      </svg>
    );
  }
  if (platform === "android") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M17.6 9.48 19.44 6.3a.6.6 0 0 0-.22-.82.6.6 0 0 0-.82.22l-1.88 3.24a11.3 11.3 0 0 0-9.04 0L5.6 5.7a.6.6 0 0 0-.82-.22.6.6 0 0 0-.22.82L6.4 9.48C3.3 11.25 1.28 14.44 1 18h22c-.28-3.56-2.3-6.75-5.4-8.52ZM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Z" />
      </svg>
    );
  }
  if (platform === "macos" || platform === "ios") {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83ZM15.96 6.33c.68-.83 1.14-1.97 1.01-3.12-.98.04-2.18.65-2.88 1.48-.63.72-1.18 1.89-1.03 3.01 1.1.08 2.21-.55 2.9-1.37Z" />
      </svg>
    );
  }
  if (platform === "linux") {
    return <Terminal className={className} />;
  }
  if (platform === "other") {
    return <Package className={className} />;
  }
  return <Smartphone className={className} />;
}
