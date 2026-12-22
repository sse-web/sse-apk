import {
  defineEventHandler,
  deleteCookie,
  getCookie,
  getQuery,
  sendRedirect,
  setCookie,
  setHeader,
  type H3Event,
} from "h3";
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
} from "../../../utils/auth";

interface OAuthStatePayload {
  state: string;
  verifier: string;
  nextPath: string;
  redirectUri?: string;
  mobileRedirect?: string | null;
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
}) {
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

function finishSuccess(event: H3Event, done: CompletedCallback) {
  const appBase = getAppBaseUrl(event);
  setHeader(event, "Cache-Control", "private, no-store");
  deleteCookie(event, OAUTH_STATE_COOKIE, { path: "/" });
  setCookie(
    event,
    SESSION_COOKIE,
    done.cookieValue,
    getCookieSecurityOptions(60 * 60 * 24 * 30, event)
  );
  const mobile = sanitizeMobileRedirect(done.mobileRedirect);
  if (mobile) {
    return sendRedirect(
      event,
      `${mobile}?token=${encodeURIComponent(done.cookieValue)}`
    );
  }
  return sendRedirect(
    event,
    `${appBase}${sanitizeNextPath(done.nextPath, "/")}`
  );
}

export default defineEventHandler(async (event) => {
  const appBase = getAppBaseUrl(event);
  const query = getQuery(event);
  const code = query.code ? String(query.code) : null;
  const state = query.state ? String(query.state) : null;
  const oauthError = query.error ? String(query.error) : null;

  const rawState = getCookie(event, OAUTH_STATE_COOKIE);
  const saved = rawState
    ? decryptCookiePayload<OAuthStatePayload>(rawState)
    : null;
  const mobileRedirect = sanitizeMobileRedirect(saved?.mobileRedirect);

  const fail = (msg: string) => {
    setHeader(event, "Cache-Control", "private, no-store");
    deleteCookie(event, OAUTH_STATE_COOKIE, { path: "/" });
    if (mobileRedirect) {
      return sendRedirect(
        event,
        `${mobileRedirect}?error=${encodeURIComponent(msg)}`
      );
    }
    return sendRedirect(
      event,
      `${appBase}/sign-in?error=${encodeURIComponent(msg)}`
    );
  };

  if (oauthError) {
    const existing = getSession(event);
    if (existing && !mobileRedirect) return sendRedirect(event, `${appBase}/`);
    return fail(
      query.error_description
        ? String(query.error_description)
        : `SSE Accounts sign-in cancelled (${oauthError}).`
    );
  }

  if (code) {
    const cached = getCompletedMap().get(code);
    if (cached && cached.expiresAt > Date.now()) {
      return finishSuccess(event, cached);
    }
    const inflight = getInflightMap().get(code);
    if (inflight) {
      const shared = await inflight;
      if (shared) return finishSuccess(event, shared);
    }
  }

  if (!code || !state || !saved || saved.state !== state) {
    const existing = getSession(event);
    if (existing && !mobileRedirect) {
      deleteCookie(event, OAUTH_STATE_COOKIE, { path: "/" });
      return sendRedirect(
        event,
        `${appBase}${sanitizeNextPath(saved?.nextPath, "/")}`
      );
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
      const existing = getSession(event);
      if (existing && !mobileRedirect) {
        deleteCookie(event, OAUTH_STATE_COOKIE, { path: "/" });
        return sendRedirect(
          event,
          `${appBase}${sanitizeNextPath(saved.nextPath, "/")}`
        );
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
      mobileRedirect,
      expiresAt: Date.now() + 90_000,
    };
    getCompletedMap().set(code, done);
    settle(done);
    return finishSuccess(event, done);
  } catch {
    const existing = getSession(event);
    if (existing && !mobileRedirect) {
      return sendRedirect(
        event,
        `${appBase}${sanitizeNextPath(saved.nextPath, "/")}`
      );
    }
    return fail("Unexpected error completing SSE Accounts sign-in.");
  } finally {
    settle(null);
    inflightMap.delete(code);
  }
});
