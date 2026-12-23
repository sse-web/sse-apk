import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  decryptCookiePayload,
  encryptCookiePayload,
  getAccountsBaseUrl,
  getAppBaseUrl,
  getCookieSecurityOptions,
  getOAuthClientId,
  getOAuthClientSecret,
  getSession,
  isApkAdmin,
  sanitizeMobileRedirect,
  sanitizeNextPath,
  type StoredApkSession,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface OAuthStatePayload {
  state: string;
  verifier: string;
  nextPath: string;
  mobileRedirect?: string | null;
  redirectUri?: string;
  createdAt: number;
}

interface CompletedCallback {
  cookieValue: string;
  nextPath: string;
  mobileRedirect?: string | null;
  expiresAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var _sseApkOAuthCompleted: Map<string, CompletedCallback> | undefined;
  // eslint-disable-next-line no-var
  var _sseApkOAuthInflight:
    | Map<string, Promise<CompletedCallback | null>>
    | undefined;
}

function getCompletedMap() {
  if (!globalThis._sseApkOAuthCompleted) {
    globalThis._sseApkOAuthCompleted = new Map();
  }
  const now = Date.now();
  for (const [k, v] of globalThis._sseApkOAuthCompleted.entries()) {
    if (v.expiresAt <= now) globalThis._sseApkOAuthCompleted.delete(k);
  }
  return globalThis._sseApkOAuthCompleted;
}

function getInflightMap() {
  if (!globalThis._sseApkOAuthInflight) {
    globalThis._sseApkOAuthInflight = new Map();
  }
  return globalThis._sseApkOAuthInflight;
}

async function exchangeToken(params: {
  tokenUrl: string;
  code: string;
  redirectUri: string;
  verifier: string;
  clientId: string;
  clientSecret: string;
  authMethod: "basic" | "post" | "none";
}): Promise<{
  ok: boolean;
  status: number;
  data: {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  } | null;
}> {
  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.verifier,
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };

  if (params.authMethod === "basic") {
    const encodedId = encodeURIComponent(params.clientId);
    const encodedSecret = encodeURIComponent(params.clientSecret);
    headers.Authorization = `Basic ${Buffer.from(
      `${encodedId}:${encodedSecret}`,
      "utf8"
    ).toString("base64")}`;
  } else if (params.authMethod === "post") {
    form.set("client_id", params.clientId);
    form.set("client_secret", params.clientSecret);
  } else {
    form.set("client_id", params.clientId);
  }

  const res = await fetch(params.tokenUrl, {
    method: "POST",
    headers,
    body: form.toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  const data = (await res.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  } | null;

  return { ok: res.ok, status: res.status, data };
}

function buildSuccessRedirect(req: Request, done: CompletedCallback) {
  const mobile = sanitizeMobileRedirect(done.mobileRedirect);
  if (mobile) {
    const sep = mobile.includes("?") ? "&" : "?";
    const target = `${mobile}${sep}token=${encodeURIComponent(done.cookieValue)}`;
    const res = NextResponse.redirect(target);
    res.headers.set("Cache-Control", "private, no-store");
    res.cookies.delete(OAUTH_STATE_COOKIE);
    res.cookies.set(
      SESSION_COOKIE,
      done.cookieValue,
      getCookieSecurityOptions(60 * 60 * 24 * 30, req)
    );
    return res;
  }

  const appBase = getAppBaseUrl(req);
  const res = NextResponse.redirect(
    new URL(sanitizeNextPath(done.nextPath, "/"), appBase)
  );
  res.headers.set("Cache-Control", "private, no-store");
  res.cookies.delete(OAUTH_STATE_COOKIE);
  res.cookies.set(
    SESSION_COOKIE,
    done.cookieValue,
    getCookieSecurityOptions(60 * 60 * 24 * 30, req)
  );
  return res;
}

export async function GET(req: Request) {
  const appBase = getAppBaseUrl(req);
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");

  const fail = (msg: string) => {
    const res = NextResponse.redirect(
      new URL(`/sign-in?error=${encodeURIComponent(msg)}`, appBase)
    );
    res.headers.set("Cache-Control", "private, no-store");
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  };

  if (oauthError) {
    const existing = await getSession();
    if (existing) return NextResponse.redirect(new URL("/", appBase));
    return fail(
      searchParams.get("error_description") ||
        `SSE Accounts sign-in cancelled (${oauthError}).`
    );
  }

  if (code) {
    const cached = getCompletedMap().get(code);
    if (cached && cached.expiresAt > Date.now()) {
      return buildSuccessRedirect(req, cached);
    }
    const inflight = getInflightMap().get(code);
    if (inflight) {
      const shared = await inflight;
      if (shared) return buildSuccessRedirect(req, shared);
    }
  }

  const jar = await cookies();
  const rawState = jar.get(OAUTH_STATE_COOKIE)?.value;
  const saved = rawState
    ? decryptCookiePayload<OAuthStatePayload>(rawState)
    : null;

  if (!code || !state || !saved || saved.state !== state) {
    const existing = await getSession();
    if (existing) {
      const res = NextResponse.redirect(
        new URL(sanitizeNextPath(saved?.nextPath, "/"), appBase)
      );
      res.cookies.delete(OAUTH_STATE_COOKIE);
      return res;
    }
    return fail("Sign-in session expired or state mismatch. Please try again.");
  }

  let resolveInflight: (v: CompletedCallback | null) => void = () => {};
  let settled = false;
  const settle = (v: CompletedCallback | null) => {
    if (settled) return;
    settled = true;
    resolveInflight(v);
  };
  const inflightMap = getInflightMap();
  const inflightPromise = new Promise<CompletedCallback | null>((resolve) => {
    resolveInflight = resolve;
  });
  inflightMap.set(code, inflightPromise);

  try {
    const clientId = getOAuthClientId();
    const clientSecret = getOAuthClientSecret();
    const redirectUri = saved.redirectUri || `${appBase}/api/auth/callback/sse`;
    const accountsBase = getAccountsBaseUrl();
    const tokenUrl = `${accountsBase}/api/auth/oauth2/token`;

    let attempt = await exchangeToken({
      tokenUrl,
      code,
      redirectUri,
      verifier: saved.verifier,
      clientId,
      clientSecret,
      authMethod: clientSecret ? "basic" : "none",
    });

    if (
      !attempt.ok &&
      clientSecret &&
      (attempt.status === 400 || attempt.status === 401) &&
      attempt.data?.error === "invalid_client"
    ) {
      const postAttempt = await exchangeToken({
        tokenUrl,
        code,
        redirectUri,
        verifier: saved.verifier,
        clientId,
        clientSecret,
        authMethod: "post",
      });
      if (postAttempt.ok) attempt = postAttempt;
    }

    if (!attempt.ok || !attempt.data?.access_token) {
      const existing = await getSession();
      if (existing) {
        const res = NextResponse.redirect(
          new URL(sanitizeNextPath(saved.nextPath, "/"), appBase)
        );
        res.cookies.delete(OAUTH_STATE_COOKIE);
        return res;
      }
      return fail(
        attempt.data?.error_description ||
          "Could not exchange SSE Accounts authorization code."
      );
    }

    const tokenData = attempt.data;
    const accessToken = attempt.data.access_token;

    const userRes = await fetch(`${accountsBase}/api/auth/oauth2/userinfo`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (!userRes.ok) {
      return fail("Could not load your SSE Accounts profile.");
    }

    const claims = (await userRes.json()) as Record<string, unknown>;
    const sub = String(claims.sub || "").trim();
    if (!sub) return fail("Invalid SSE Accounts user payload.");

    const email =
      typeof claims.email === "string" && claims.email.trim()
        ? claims.email.trim()
        : `${sub}@sse-world.local`;
    const picture =
      typeof claims.picture === "string"
        ? claims.picture
        : typeof claims.image === "string"
          ? claims.image
          : null;
    const username =
      typeof claims.username === "string"
        ? claims.username
        : typeof claims.preferred_username === "string"
          ? claims.preferred_username
          : null;
    const discordId =
      typeof claims.discord_id === "string" ? claims.discord_id : null;
    const sseRole =
      typeof claims.sse_role === "string" ? claims.sse_role : "member";
    const sseRoles = Array.isArray(claims.sse_roles)
      ? claims.sse_roles.map(String)
      : [sseRole];
    const ssePermissions = Array.isArray(claims.sse_permissions)
      ? claims.sse_permissions.map(String)
      : [];

    const sessionPayload: StoredApkSession = {
      user: {
        sub,
        name: String(claims.name || username || email),
        username,
        email,
        image: picture,
        discordId,
        sseRole,
        sseRoles,
        ssePermissions,
        isAdmin: isApkAdmin({
          discordId,
          email,
          username,
          sseRole,
          sseRoles,
          ssePermissions,
        }),
      },
      accessToken,
      refreshToken: tokenData.refresh_token || null,
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 30,
    };

    const done: CompletedCallback = {
      cookieValue: encryptCookiePayload(sessionPayload),
      nextPath: saved.nextPath,
      mobileRedirect: saved.mobileRedirect || null,
      expiresAt: Date.now() + 90_000,
    };
    getCompletedMap().set(code, done);
    settle(done);
    return buildSuccessRedirect(req, done);
  } catch {
    const existing = await getSession();
    if (existing) {
      return NextResponse.redirect(
        new URL(sanitizeNextPath(saved.nextPath, "/"), appBase)
      );
    }
    return fail("Unexpected error completing SSE Accounts sign-in.");
  } finally {
    settle(null);
    inflightMap.delete(code);
  }
}
