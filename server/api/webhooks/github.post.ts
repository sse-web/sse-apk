import crypto from "node:crypto";
import {
  defineEventHandler,
  getRequestHeader,
  readRawBody,
  setResponseStatus,
} from "h3";
import { invalidateGitHubRepoCache } from "../../utils/github-sync";
import { invalidateUpdateCache } from "../../utils/updates";

function verifySignature(
  secret: string,
  payload: string,
  signatureHeader: string | undefined
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = `sha256=${crypto
    .createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("hex")}`;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export default defineEventHandler(async (event) => {
  const rawBody = (await readRawBody(event, "utf8")) || "";
  const secret = (process.env.GITHUB_WEBHOOK_SECRET || "").trim();

  if (secret) {
    const sig = getRequestHeader(event, "x-hub-signature-256");
    if (!verifySignature(secret, rawBody, sig)) {
      setResponseStatus(event, 401);
      return { error: "Invalid webhook signature." };
    }
  }

  const eventName = (getRequestHeader(event, "x-github-event") || "").toLowerCase();
  if (eventName === "ping") {
    return { ok: true, pong: true };
  }

  let payload: { repository?: { full_name?: string }; action?: string } | null =
    null;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    setResponseStatus(event, 400);
    return { error: "Invalid JSON payload." };
  }

  const repoFullName = String(payload?.repository?.full_name || "").trim();
  if (repoFullName) {
    invalidateGitHubRepoCache(repoFullName);
    invalidateUpdateCache(repoFullName);
  }

  return {
    ok: true,
    event: eventName,
    repo: repoFullName || null,
    cacheInvalidated: Boolean(repoFullName),
  };
});
