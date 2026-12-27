import { invalidatePluginCache } from "@/lib/plugins";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { invalidateGitHubRepoCache } from "@/lib/github-sync";
import { invalidateUpdateCache } from "@/lib/updates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function verifySignature(
  secret: string,
  payload: string,
  signatureHeader: string | null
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

export async function POST(req: Request) {
  const rawBody = await req.text();
  const secret = (process.env.GITHUB_WEBHOOK_SECRET || "").trim();

  if (secret) {
    const sig = req.headers.get("x-hub-signature-256");
    if (!verifySignature(secret, rawBody, sig)) {
      return NextResponse.json(
        { error: "Invalid webhook signature." },
        { status: 401 }
      );
    }
  }

  const event = (req.headers.get("x-github-event") || "").toLowerCase();
  if (event === "ping") {
    return NextResponse.json({ ok: true, pong: true });
  }

  let payload: { repository?: { full_name?: string }; action?: string } | null =
    null;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const repoFullName = String(payload?.repository?.full_name || "").trim();
  if (repoFullName) {
    invalidateGitHubRepoCache(repoFullName);
    invalidateUpdateCache(repoFullName);
    invalidatePluginCache();
  }

  return NextResponse.json({
    ok: true,
    event,
    repo: repoFullName || null,
    cacheInvalidated: Boolean(repoFullName),
  });
}
