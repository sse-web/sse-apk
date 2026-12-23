export type PlatformId =
  | "android"
  | "windows"
  | "macos"
  | "linux"
  | "ios"
  | "other";

export type FileFormat =
  | "apk"
  | "aab"
  | "exe"
  | "msi"
  | "dmg"
  | "pkg"
  | "appimage"
  | "deb"
  | "rpm"
  | "ipa"
  | "zip"
  | "tar.gz"
  | "other";

export type CpuArch =
  | "universal"
  | "x64"
  | "arm64"
  | "x86"
  | "armeabi-v7a";

export type ApprovalStatus = "approved" | "pending" | "rejected";

export interface ApkUser {
  sub: string;
  name: string;
  username: string | null;
  email: string;
  image: string | null;
  discordId: string | null;
  sseRole: string;
  sseRoles: string[];
  ssePermissions: string[];
  isAdmin: boolean;
}

export interface DeveloperOrgDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  websiteUrl: string | null;
  githubUrl: string | null;
  logo: string | null;
  ownerUserId: string;
  ownerUsername: string | null;
  verified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GitHubSyncConfig {
  enabled: boolean;
  repo: string;
  includeKeywords: string[];
  excludeKeywords: string[];
  includeFormats: FileFormat[];
  includePrereleases: boolean;
  maxReleases: number;
}

export interface ReleaseBuildDTO {
  id: string;
  version: string;
  platform: PlatformId;
  fileFormat: FileFormat;
  arch: CpuArch;
  edition: string;
  fileName: string;
  fileSize: string;
  sha256: string | null;
  minOsVersion: string | null;
  changelog: string;
  isLatest: boolean;
  isPrerelease: boolean;
  isDeprecated: boolean;
  deprecationReason?: string | null;
  downloadCount: number;
  source?: "github" | "manual";
  hasDownloadUrl: boolean;
  downloadUrl?: string;
  createdAt: string;
}

export interface ApkAppDTO {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  whatsNew: string;
  packageName: string | null;
  minAndroidVersion: string | null;
  developerName: string;
  organizationSlug: string | null;
  ownerUserId: string | null;
  ownerUsername: string | null;
  approvalStatus: ApprovalStatus;
  approvalNote: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  contentRating: string;
  releasedAt: string | null;
  tags: string[];
  category: string;
  accent: string;
  icon: string | null;
  iconSvg: string | null;
  websiteUrl: string | null;
  githubUrl: string | null;
  screenshots: string[];
  githubSync: GitHubSyncConfig | null;
  lastSyncedAt: string | null;
  syncError: string | null;
  availablePlatforms: PlatformId[];
  editions: string[];
  releaseNotes: Record<string, string>;
  deprecatedVersions: string[];
  deprecatedReleaseIds: string[];
  deprecationReasons: Record<string, string>;
  releases: ReleaseBuildDTO[];
  featured: boolean;
  recommended: boolean;
  published: boolean;
  totalDownloads: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DownloadLogDTO {
  id: string;
  appSlug: string;
  appName: string;
  releaseId: string;
  version: string;
  platform: PlatformId;
  fileFormat: FileFormat;
  fileName: string;
  downloadedAt: string;
  latestVersion: string | null;
  latestReleaseId: string | null;
  updateAvailable: boolean;
}

export interface LauncherAppItem {
  id: string;
  name: string;
  href: string;
  domain: string;
  badge: string;
  accent: string;
  icon: string | null;
  iconSvg: string | null;
}
