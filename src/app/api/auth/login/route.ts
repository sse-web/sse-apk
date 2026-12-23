import crypto from "crypto";
import { NextResponse } from "next/server";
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
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const appBase = getAppBaseUrl(req);
  const { searchParams } = new URL(req.url);
  const nextPath = sanitizeNextPath(searchParams.get("next"), "/");
  const mobileRedirect = sanitizeMobileRedirect(
    searchParams.get("mobile_redirect") || searchParams.get("redirect_scheme")
  );

  const clientId = getOAuthClientId();
  if (!clientId) {
    return NextResponse.redirect(
      new URL(
        `/sign-in?error=${encodeURIComponent(
          "SSE_CLIENT_ID is not configured in environment variables."
        )}`,
        appBase
      )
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
    mobileRedirect,
    redirectUri,
    createdAt: Date.now(),
  });

  const res = NextResponse.redirect(authUrl.toString());
  res.headers.set(
    "Cache-Control",
    "private, no-store, no-cache, must-revalidate, max-age=0"
  );
  res.cookies.set(OAUTH_STATE_COOKIE, payload, getCookieSecurityOptions(600, req));
  return res;
}
