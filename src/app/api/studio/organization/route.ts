import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  DEFAULT_ORG_NAME,
  DEFAULT_ORG_SLUG,
  getDeveloperOrgByOwner,
  getDeveloperOrgBySlug,
  upsertDeveloperOrg,
} from "@/lib/orgs-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

const orgBodySchema = z.object({
  name: z.string().trim().min(2, "Organization name must be at least 2 characters.").max(80),
  slug: z.string().trim().max(64).optional(),
  description: z.string().trim().max(600).optional().default(""),
  websiteUrl: z.string().trim().url("Enter a valid https:// website URL.").optional().or(z.literal("")),
  githubUrl: z.string().trim().url("Enter a valid https:// GitHub URL.").optional().or(z.literal("")),
  logo: z.string().trim().max(350_000).optional().or(z.literal("")),
});

export async function GET() {
  const sess = await getSession();
  if (!sess) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: NO_CACHE }
    );
  }

  let org = await getDeveloperOrgByOwner(sess.user.sub);
  if (!org && sess.user.isAdmin) {
    org = await getDeveloperOrgBySlug(DEFAULT_ORG_SLUG);
  }

  return NextResponse.json(
    {
      organization: org,
      defaultOrg: {
        name: DEFAULT_ORG_NAME,
        slug: DEFAULT_ORG_SLUG,
      },
      isAdmin: sess.user.isAdmin,
    },
    { headers: NO_CACHE }
  );
}

export async function POST(req: Request) {
  const sess = await getSession();
  if (!sess) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: NO_CACHE }
    );
  }

  const raw = await req.json().catch(() => null);
  const parsed = orgBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid organization details." },
      { status: 400, headers: NO_CACHE }
    );
  }

  try {
    const saved = await upsertDeveloperOrg(sess.user, parsed.data);
    return NextResponse.json(
      { ok: true, organization: saved },
      { status: 200, headers: NO_CACHE }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not save organization.";
    return NextResponse.json({ error: msg }, { status: 400, headers: NO_CACHE });
  }
}
