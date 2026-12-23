import crypto from "crypto";
import { cookies, headers } from "next/headers";
import type { ApkUser } from "./types";

export const SESSION_COOKIE = "sse_apk_session";
export const OAUTH_STATE_COOKIE = "sse_apk_oauth_state";

export interface StoredApkSession {
  user: ApkUser;
  accessToken: string;
  refreshToken?: string | null;
  expiresAt: number;
}

function normalizeUrl(raw?: string | null): string {
  const cleaned = (raw || "").trim().replace(/\/+$/, "");
  if (!cleaned) return "";
  return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
}

export function sanitizeNextPath(
  raw: string | null | undefined,
  fallback = "/"
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\") || /[\u0000-\u001f]/.test(trimmed)) return fallback;
  if (trimmed.startsWith("/api/auth")) return fallback;
  return trimmed;
}

export function sanitizeMobileRedirect(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    /^sse\.world\.store:\/\//i.test(trimmed) ||
    /^ssestore:\/\//i.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

export function getAccountsBaseUrl(): string {
  return (
    normalizeUrl(process.env.SSE_ISSUER_URL) ||
    normalizeUrl(process.env.SSE_ACCOUNTS_URL) ||
    normalizeUrl(process.env.NEXT_PUBLIC_SSE_ACCOUNTS_URL) ||
    "https://sse-account.vercel.app"
  );
}

export function getAppBaseUrl(req?: Request): string {
  if (req) {
    try {
      const fHost = (req.headers.get("x-forwarded-host") || "")
        .split(",")[0]
        .trim();
      const fProto = (req.headers.get("x-forwarded-proto") || "https")
        .split(",")[0]
        .trim();
      if (fHost) return `${fProto}://${fHost}`.replace(/\/+$/, "");
      const u = new URL(req.url);
      if (u.origin && u.origin !== "null") return u.origin.replace(/\/+$/, "");
    } catch {
      /* fallback */
    }
  }
  return (
    normalizeUrl(process.env.NEXT_PUBLIC_APP_URL) ||
    normalizeUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
    normalizeUrl(process.env.VERCEL_URL) ||
    "http://localhost:3000"
  );
}

export function getOAuthClientId(): string {
  return (
    process.env.SSE_CLIENT_ID ||
    process.env.SSE_OAUTH_CLIENT_ID ||
    ""
  ).trim();
}

export function getOAuthClientSecret(): string {
  return (
    process.env.SSE_CLIENT_SECRET ||
    process.env.SSE_OAUTH_CLIENT_SECRET ||
    ""
  ).trim();
}

function getSessionSecret(): Buffer {
  const raw =
    (process.env.SESSION_SECRET || "").trim() ||
    (process.env.BETTER_AUTH_SECRET || "").trim() ||
    getOAuthClientSecret() ||
    "sse-apk-dev-fallback-secret-change-in-production";
  return crypto.createHash("sha256").update(raw, "utf8").digest();
}

export function encryptCookiePayload(data: unknown): string {
  const key = getSessionSecret();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(data), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decryptCookiePayload<T>(token: string): T | null {
  try {
    const buf = Buffer.from(token, "base64url");
    if (buf.length < 29) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", getSessionSecret(), iv);
    decipher.setAuthTag(tag);
    const out = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(out.toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto
    .createHash("sha256")
    .update(verifier, "utf8")
    .digest("base64url");
  return { verifier, challenge };
}

export function getCookieSecurityOptions(maxAgeSeconds: number, req?: Request) {
  const isHttps =
    getAppBaseUrl(req).startsWith("https://") ||
    process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isHttps,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function isApkAdmin(params: {
  discordId?: string | null;
  email?: string | null;
  username?: string | null;
  sseRole?: string | null;
  sseRoles?: string[];
  ssePermissions?: string[];
}): boolean {
  const adminDiscordIds = new Set(
    (process.env.APK_ADMIN_DISCORD_IDS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const adminEmails = new Set(
    (process.env.APK_ADMIN_EMAILS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const adminUsernames = new Set(
    (process.env.APK_ADMIN_USERNAMES || "")
      .split(",")
      .map((s) => s.trim().toLowerCase().replace(/^@+/, ""))
      .filter(Boolean)
  );

  if (params.discordId && adminDiscordIds.has(params.discordId)) return true;
  if (params.email && adminEmails.has(params.email.toLowerCase())) return true;
  if (params.username && adminUsernames.has(params.username.toLowerCase()))
    return true;

  const roles = new Set(
    [params.sseRole || "", ...(params.sseRoles || [])]
      .map((r) => r.toLowerCase())
      .filter(Boolean)
  );
  if (
    roles.has("head") ||
    roles.has("owner") ||
    roles.has("admin") ||
    roles.has("core_developer")
  ) {
    return true;
  }

  const perms = new Set((params.ssePermissions || []).map((p) => p.toLowerCase()));
  return perms.has("*") || perms.has("accounts:admin") || perms.has("apk:admin");
}

export async function getSession(): Promise<StoredApkSession | null> {
  const jar = await cookies();
  let raw = jar.get(SESSION_COOKIE)?.value;

  if (!raw) {
    try {
      const hdrs = await headers();
      const authHeader = hdrs.get("authorization") || "";
      if (/^Bearer\s+/i.test(authHeader)) {
        raw = authHeader.replace(/^Bearer\s+/i, "").trim();
      }
    } catch {
      /* ignore when outside request context */
    }
  }

  if (!raw) return null;
  const parsed = decryptCookiePayload<StoredApkSession>(raw);
  if (!parsed?.user?.sub) return null;
  if (parsed.expiresAt && Date.now() >= parsed.expiresAt) return null;

  parsed.user.isAdmin = isApkAdmin({
    discordId: parsed.user.discordId,
    email: parsed.user.email,
    username: parsed.user.username,
    sseRole: parsed.user.sseRole,
    sseRoles: parsed.user.sseRoles,
    ssePermissions: parsed.user.ssePermissions,
  });
  return parsed;
}
