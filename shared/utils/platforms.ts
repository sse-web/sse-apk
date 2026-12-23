import type { CpuArch, FileFormat, PlatformId, ReleaseBuildDTO } from "../types/apk";

export interface PlatformMeta {
  id: PlatformId;
  label: string;
  shortLabel: string;
  accent: string;
  primaryExt: string;
  formats: FileFormat[];
  installNote: string;
}

export const PLATFORMS: PlatformMeta[] = [
  {
    id: "android",
    label: "Android",
    shortLabel: "Android",
    accent: "#10b981",
    primaryExt: ".apk",
    formats: ["apk", "aab", "zip"],
    installNote:
      "Open the downloaded .apk file on Android and allow 'Install unknown apps' for your browser if prompted. (.aab files are Google Play bundles and cannot be side-loaded directly.)",
  },
  {
    id: "windows",
    label: "Windows",
    shortLabel: "Windows",
    accent: "#0ea5e9",
    primaryExt: ".exe",
    formats: ["exe", "msi", "zip"],
    installNote:
      "Run the downloaded .exe or .msi installer. If Windows SmartScreen appears, click 'More info' → 'Run anyway'.",
  },
  {
    id: "macos",
    label: "macOS",
    shortLabel: "macOS",
    accent: "#8b5cf6",
    primaryExt: ".dmg",
    formats: ["dmg", "pkg", "zip"],
    installNote:
      "Open the .dmg image and drag the app into Applications. Right-click → Open on first launch if Gatekeeper prompts.",
  },
  {
    id: "linux",
    label: "Linux",
    shortLabel: "Linux",
    accent: "#d97706",
    primaryExt: ".AppImage",
    formats: ["appimage", "deb", "rpm", "tar.gz", "zip"],
    installNote:
      "For .AppImage, run `chmod +x file.AppImage && ./file.AppImage`. For .deb, install via `sudo apt install ./file.deb`.",
  },
  {
    id: "ios",
    label: "iOS",
    shortLabel: "iOS",
    accent: "#ec4899",
    primaryExt: ".ipa",
    formats: ["ipa", "zip"],
    installNote:
      "Install .ipa packages using AltStore, SideStore, or Sideloadly with your Apple ID.",
  },
  {
    id: "other",
    label: "Other / Archive",
    shortLabel: "Other",
    accent: "#64748b",
    primaryExt: ".zip",
    formats: ["zip", "tar.gz", "other"],
    installNote:
      "Extract the downloaded archive or follow the README included inside the package.",
  },
];

export const PLATFORM_MAP: Record<PlatformId, PlatformMeta> = PLATFORMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PlatformId, PlatformMeta>
);

export const ALL_FILE_FORMATS: Array<{ value: FileFormat; label: string }> = [
  { value: "apk", label: ".apk (Android Package)" },
  { value: "aab", label: ".aab (Play Store Bundle)" },
  { value: "exe", label: ".exe (Windows Installer)" },
  { value: "msi", label: ".msi (Windows MSI)" },
  { value: "dmg", label: ".dmg (macOS Disk Image)" },
  { value: "pkg", label: ".pkg (macOS Package)" },
  { value: "appimage", label: ".AppImage (Linux)" },
  { value: "deb", label: ".deb (Debian / Ubuntu)" },
  { value: "rpm", label: ".rpm (Fedora / RHEL)" },
  { value: "ipa", label: ".ipa (iOS Package)" },
  { value: "zip", label: ".zip (Archive)" },
  { value: "tar.gz", label: ".tar.gz (Tarball)" },
  { value: "other", label: "Other File" },
];

/** Default direct-installable formats (excludes .aab Play Store bundles by default). */
export const DEFAULT_SYNC_FORMATS: FileFormat[] = [
  "apk",
  "exe",
  "msi",
  "dmg",
  "pkg",
  "appimage",
  "deb",
  "rpm",
  "ipa",
];

export const ALL_ARCHS: Array<{ value: CpuArch; label: string }> = [
  { value: "universal", label: "Universal" },
  { value: "x64", label: "x64 (64-bit)" },
  { value: "arm64", label: "ARM64 (Apple Silicon / Modern Mobile)" },
  { value: "x86", label: "x86 (32-bit)" },
  { value: "armeabi-v7a", label: "ARMv7 (32-bit Android)" },
];

export function formatExtLabel(fmt: FileFormat): string {
  if (fmt === "appimage") return ".AppImage";
  if (fmt === "other") return "File";
  return `.${fmt}`;
}

export function getMimeTypeForFormat(fmt: FileFormat): string {
  switch (fmt) {
    case "apk":
      return "application/vnd.android.package-archive";
    case "aab":
      return "application/octet-stream";
    case "exe":
      return "application/vnd.microsoft.portable-executable";
    case "msi":
      return "application/x-msi";
    case "dmg":
      return "application/x-apple-diskimage";
    case "pkg":
      return "application/x-newton-compatible-pkg";
    case "deb":
      return "application/vnd.debian.binary-package";
    case "rpm":
      return "application/x-rpm";
    case "zip":
      return "application/zip";
    case "tar.gz":
      return "application/gzip";
    default:
      return "application/octet-stream";
  }
}

export function detectClientPlatform(): PlatformId {
  if (typeof navigator === "undefined") return "windows";
  const uaDataPlatform = (
    navigator as Navigator & { userAgentData?: { platform?: string } }
  ).userAgentData?.platform;
  const raw = `${uaDataPlatform || ""} ${navigator.platform || ""} ${
    navigator.userAgent || ""
  }`.toLowerCase();

  if (raw.includes("android")) return "android";
  if (
    raw.includes("iphone") ||
    raw.includes("ipad") ||
    raw.includes("ipod") ||
    (raw.includes("mac") &&
      typeof document !== "undefined" &&
      "ontouchend" in document &&
      (navigator.maxTouchPoints || 0) > 1)
  ) {
    return "ios";
  }
  if (raw.includes("win")) return "windows";
  if (raw.includes("mac") || raw.includes("darwin")) return "macos";
  if (raw.includes("linux") || raw.includes("x11") || raw.includes("ubuntu")) {
    return "linux";
  }
  return "other";
}

export function detectClientArch(): CpuArch {
  if (typeof navigator === "undefined") return "universal";
  const ua = (navigator.userAgent || "").toLowerCase();
  if (ua.includes("arm64") || ua.includes("aarch64")) return "arm64";
  if (ua.includes("x86_64") || ua.includes("win64") || ua.includes("wow64")) {
    return "x64";
  }
  return "universal";
}

export function detectClientOs(): { platform: PlatformId; arch: CpuArch } {
  return {
    platform: detectClientPlatform(),
    arch: detectClientArch(),
  };
}

/**
 * Infers an app edition/variant label from a filename (e.g. "focusflow-lite-v1.0.apk" -> "Lite").
 */
export function detectEditionFromFilename(fileName: string): string {
  const low = (fileName || "").toLowerCase();
  if (/(^|[-_.\s])lite([-_.\s]|$)/i.test(low)) return "Lite";
  if (/(^|[-_.\s])full([-_.\s]|$)/i.test(low)) return "Full";
  if (/(^|[-_.\s])pro([-_.\s]|$)/i.test(low)) return "Pro";
  if (/(^|[-_.\s])mini([-_.\s]|$)/i.test(low)) return "Mini";
  if (/(^|[-_.\s])go([-_.\s]|$)/i.test(low)) return "Go";
  if (/(^|[-_.\s])beta([-_.\s]|$)/i.test(low)) return "Beta";
  if (/(^|[-_.\s])nightly([-_.\s]|$)/i.test(low)) return "Nightly";
  if (/(^|[-_.\s])debug([-_.\s]|$)/i.test(low)) return "Debug";
  if (/(^|[-_.\s])portable([-_.\s]|$)/i.test(low)) return "Portable";
  if (/(^|[-_.\s])foss([-_.\s]|$)/i.test(low)) return "FOSS";
  return "Standard";
}

/**
 * Detects whether a filename explicitly contains a deprecated marker token.
 */
export function isFilenameDeprecated(fileName: string): boolean {
  return /(^|[-_.\s])deprecated([-_.\s]|$)/i.test(fileName || "");
}

/**
 * Compares two version strings descending (higher semver comes first).
 */
export function compareVersionsDesc(a: string, b: string): number {
  const cleanA = (a || "").replace(/^v/i, "").split("-")[0];
  const cleanB = (b || "").replace(/^v/i, "").split("-")[0];
  const partsA = cleanA.split(".").map((n) => parseInt(n, 10));
  const partsB = cleanB.split(".").map((n) => parseInt(n, 10));
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const na = Number.isFinite(partsA[i]) ? partsA[i] : 0;
    const nb = Number.isFinite(partsB[i]) ? partsB[i] : 0;
    if (nb !== na) return nb - na;
  }
  // Stable comes before pre-release with the same base version
  const aHasPre = (a || "").includes("-");
  const bHasPre = (b || "").includes("-");
  if (aHasPre !== bHasPre) return aHasPre ? 1 : -1;
  return (b || "").localeCompare(a || "");
}

/**
 * Picks the best directly installable, non-deprecated release for a target OS (and optional edition).
 * Prioritizes:
 * 1) Non-deprecated builds only (deprecated APKs are never offered as downloadable)
 * 2) Single latest stable release
 * 3) Directly installable formats (.apk over .aab, .exe/.msi over .zip)
 * 4) Standard edition (unless a specific edition is requested)
 */
export function pickBestReleaseForPlatform(
  releases: ReleaseBuildDTO[],
  platform: PlatformId,
  edition?: string | null
): ReleaseBuildDTO | null {
  let matching = releases.filter(
    (r) => r.platform === platform && !r.isDeprecated
  );
  if (matching.length === 0) return null;

  if (edition && edition !== "all") {
    const edMatches = matching.filter(
      (r) => r.edition.toLowerCase() === edition.toLowerCase()
    );
    if (edMatches.length > 0) matching = edMatches;
  }

  const formatScore = (r: ReleaseBuildDTO): number => {
    if (r.fileFormat === "apk") return 100;
    if (r.fileFormat === "exe") return 95;
    if (r.fileFormat === "msi") return 90;
    if (r.fileFormat === "dmg") return 95;
    if (r.fileFormat === "appimage") return 95;
    if (r.fileFormat === "deb") return 90;
    if (r.fileFormat === "ipa") return 95;
    if (r.fileFormat === "aab") return 10; // Play Store bundle — deprioritize vs .apk
    return 40;
  };

  const sorted = [...matching].sort((a, b) => {
    const aRank = a.isLatest && !a.isPrerelease ? 3 : !a.isPrerelease ? 2 : 1;
    const bRank = b.isLatest && !b.isPrerelease ? 3 : !b.isPrerelease ? 2 : 1;
    if (bRank !== aRank) return bRank - aRank;

    const fDiff = formatScore(b) - formatScore(a);
    if (fDiff !== 0) return fDiff;

    if (!edition) {
      const aStd = a.edition === "Standard" || a.edition === "Full" ? 1 : 0;
      const bStd = b.edition === "Standard" || b.edition === "Full" ? 1 : 0;
      if (bStd !== aStd) return bStd - aStd;
    }

    const timeDiff = b.createdAt.localeCompare(a.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return compareVersionsDesc(a.version, b.version);
  });

  return sorted[0] || null;
}

const SKIPPED_ASSET_RE =
  /(\.blockmap|\.yml|\.yaml|\.json|\.txt|\.md|\.sig|\.asc|\.sha256|\.sha512|\.md5|\.sum|\.nupkg|\.pdb|\.d\.ts|\.map|^releases$|^checksums?)/i;

const ALLOWED_INSTALLABLE_RE =
  /(\.apk|\.aab|\.exe|\.msi|\.dmg|\.pkg|\.appimage|\.deb|\.rpm|\.ipa|\.zip|\.tar\.gz|\.tgz)$/i;

export function isInstallableReleaseAsset(fileName: string): boolean {
  const name = fileName.trim();
  if (!name) return false;
  if (SKIPPED_ASSET_RE.test(name)) return false;
  return ALLOWED_INSTALLABLE_RE.test(name);
}

export function inferPlatformAndFormatFromFilename(fileName: string): {
  platform: PlatformId;
  fileFormat: FileFormat;
  arch: CpuArch;
  edition: string;
} {
  const low = fileName.toLowerCase();
  const edition = detectEditionFromFilename(fileName);
  let arch: CpuArch = "universal";
  if (low.includes("arm64") || low.includes("aarch64")) arch = "arm64";
  else if (low.includes("x64") || low.includes("amd64") || low.includes("x86_64"))
    arch = "x64";
  else if (low.includes("armv7") || low.includes("armeabi")) arch = "armeabi-v7a";
  else if (low.includes("x86") || low.includes("ia32")) arch = "x86";

  if (low.endsWith(".apk")) return { platform: "android", fileFormat: "apk", arch, edition };
  if (low.endsWith(".aab")) return { platform: "android", fileFormat: "aab", arch, edition };
  if (low.endsWith(".exe")) return { platform: "windows", fileFormat: "exe", arch, edition };
  if (low.endsWith(".msi")) return { platform: "windows", fileFormat: "msi", arch, edition };
  if (low.endsWith(".dmg")) return { platform: "macos", fileFormat: "dmg", arch, edition };
  if (low.endsWith(".pkg")) return { platform: "macos", fileFormat: "pkg", arch, edition };
  if (low.endsWith(".appimage"))
    return { platform: "linux", fileFormat: "appimage", arch, edition };
  if (low.endsWith(".deb")) return { platform: "linux", fileFormat: "deb", arch, edition };
  if (low.endsWith(".rpm")) return { platform: "linux", fileFormat: "rpm", arch, edition };
  if (low.endsWith(".ipa")) return { platform: "ios", fileFormat: "ipa", arch, edition };
  if (low.endsWith(".tar.gz") || low.endsWith(".tgz")) {
    const plat: PlatformId =
      low.includes("mac") || low.includes("darwin")
        ? "macos"
        : low.includes("win")
          ? "windows"
          : "linux";
    return { platform: plat, fileFormat: "tar.gz", arch, edition };
  }
  if (low.endsWith(".zip")) {
    const plat: PlatformId = low.includes("win")
      ? "windows"
      : low.includes("mac") || low.includes("darwin")
        ? "macos"
        : low.includes("linux")
          ? "linux"
          : low.includes("android")
            ? "android"
            : low.includes("ios")
              ? "ios"
              : "other";
    return { platform: plat, fileFormat: "zip", arch, edition };
  }
  return { platform: "other", fileFormat: "other", arch, edition };
}


/**
 * Normalizes a version string or wildcard rule (strips leading "v" and lowercases).
 */
export function normalizeVersionRule(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/^v/i, "")
    .toLowerCase();
}

/**
 * Checks whether a concrete release version (e.g. "1.1.4", "1.2.0-beta.1")
 * matches a deprecation rule such as:
 *   - exact: "1.1.4" or "v1.1.4"
 *   - major wildcard: "1.x", "v1.x", "1.*", "1.x.x"
 *   - minor wildcard: "1.1.x", "v1.1.x", "1.1.*"
 */
export function versionMatchesDeprecationRule(
  version: string,
  rule: string
): boolean {
  const v = normalizeVersionRule(version);
  const r = normalizeVersionRule(rule);
  if (!v || !r) return false;
  if (v === r) return true;

  // Strip trailing .x / .* segments (e.g. "1.x.x" -> prefix "1", "1.1.x" -> prefix "1.1")
  const parts = r.split(".").filter(Boolean);
  const hasWildcard = parts.some((p) => p === "x" || p === "*");
  if (!hasWildcard) return false;

  // Trim trailing wildcards to get prefix segments if all wildcards are trailing
  let trimmed = [...parts];
  while (
    trimmed.length > 0 &&
    (trimmed[trimmed.length - 1] === "x" || trimmed[trimmed.length - 1] === "*")
  ) {
    trimmed.pop();
  }

  if (trimmed.length === 0) {
    // Rule was just "x" or "*" -> matches everything
    return true;
  }

  // Build segment-by-segment regex
  const regexParts = trimmed.map((seg) => {
    if (seg === "x" || seg === "*") return "[^.\\-]+";
    return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });

  // Match exact prefix or prefix followed by "." or "-" (so "1.1.x" matches "1.1.0" and "1.1-beta" but NOT "1.10.0")
  const pattern = new RegExp(`^${regexParts.join("\\.")}(?:[.-]|$)`, "i");
  return pattern.test(v);
}

export interface VersionPatternOption {
  rule: string;
  displayLabel: string;
  kind: "major" | "minor" | "exact";
  matchedVersions: string[];
}

/**
 * Generates checkbox/combobox deprecation options (major v1.x, minor v1.1.x, exact v1.1.4)
 * from a list of concrete release versions.
 */
export function buildVersionPatternOptions(
  versions: string[]
): VersionPatternOption[] {
  const uniqueVersions = Array.from(
    new Set(versions.map((v) => String(v || "").trim().replace(/^v/i, "")).filter(Boolean))
  ).sort(compareVersionsDesc);

  const majorMap = new Map<string, string[]>();
  const minorMap = new Map<string, string[]>();

  for (const ver of uniqueVersions) {
    const core = ver.split("-")[0];
    const segs = core.split(".").filter(Boolean);
    if (segs.length >= 1 && /^\d+$/.test(segs[0])) {
      const majRule = `${segs[0]}.x`;
      if (!majorMap.has(majRule)) majorMap.set(majRule, []);
      majorMap.get(majRule)!.push(ver);
    }
    if (segs.length >= 2 && /^\d+$/.test(segs[0]) && /^\d+$/.test(segs[1])) {
      const minRule = `${segs[0]}.${segs[1]}.x`;
      if (!minorMap.has(minRule)) minorMap.set(minRule, []);
      minorMap.get(minRule)!.push(ver);
    }
  }

  const out: VersionPatternOption[] = [];

  for (const [rule, matched] of majorMap.entries()) {
    out.push({
      rule,
      displayLabel: `v${rule}`,
      kind: "major",
      matchedVersions: matched,
    });
  }

  for (const [rule, matched] of minorMap.entries()) {
    out.push({
      rule,
      displayLabel: `v${rule}`,
      kind: "minor",
      matchedVersions: matched,
    });
  }

  for (const ver of uniqueVersions) {
    out.push({
      rule: ver,
      displayLabel: `v${ver}`,
      kind: "exact",
      matchedVersions: [ver],
    });
  }

  return out;
}
