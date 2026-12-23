import crypto from "node:crypto";
import { defineEventHandler, getQuery, sendRedirect, setCookie, setHeader } from "h3";
import {
  OAUTH_STATE_COOKIE,
  createPkcePair,
  encryptCookiePayload,
  getAccountsBaseUrl,
  getAppBaseUrl,
  getCookieSecurityOptions,
  getOAuthClientId,
  sanitizeMobileRedirect,
  sanitizeNextPath,
} from "../../utils/auth";

export default defineEventHandler((event) => {
  const appBase = getAppBaseUrl(event);
  const query = getQuery(event);
  const nextPath = sanitizeNextPath(String(query.next || ""), "/");
  const mobileRedirect =
    String(query.mobile || "") === "1"
      ? sanitizeMobileRedirect(String(query.redirect || "sse.world.store://auth"))
      : sanitizeMobileRedirect(String(query.redirect || ""));

  const clientId = getOAuthClientId();
  if (!clientId) {
    if (mobileRedirect) {
      return sendRedirect(
        event,
        `${mobileRedirect}?error=${encodeURIComponent(
          "SSE_CLIENT_ID is not configured on SSE Store."
        )}`
      );
    }
    return sendRedirect(
      event,
      `${appBase}/sign-in?error=${encodeURIComponent(
        "SSE_CLIENT_ID is not configured in environment variables."
      )}`
    );
  }

  const state = crypto.randomBytes(24).toString("base64url");
  const { verifier, challenge } = createPkcePair();
  const redirectUri = `${appBase}/api/auth/callback/sse`;
  const scopes = (
    process.env.SSE_OAUTH_SCOPES ||
    "openid profile email offline_access sse:roles"
  ).trim();

  const authUrl = new URL(`${getAccountsBaseUrl()}/api/auth/oauth2/authorize`);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", scopes);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "S256");

  const payload = encryptCookiePayload({
    state,
    verifier,
    nextPath,
    redirectUri,
    mobileRedirect,
    createdAt: Date.now(),
  });

  setHeader(
    event,
    "Cache-Control",
    "private, no-store, no-cache, must-revalidate, max-age=0"
  );
  setCookie(event, OAUTH_STATE_COOKIE, payload, getCookieSecurityOptions(600, event));
  return sendRedirect(event, authUrl.toString());
});
