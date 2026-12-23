import { NextResponse } from "next/server";
import { z } from "zod";
import { slugifyApp } from "@/lib/apps-store";
import { getSession } from "@/lib/auth";
import { getApkCollections } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

const reviewSchema = z.object({
  decision: z.enum(["approved", "rejected", "pending"]),
  note: z.string().trim().max(400).optional().default(""),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const sess = await getSession();
  if (!sess || !sess.user.isAdmin) {
    return NextResponse.json(
      { error: "Admin or owner access required to review apps." },
      { status: 403, headers: NO_CACHE }
    );
  }

  const { slug } = await context.params;
  const cleanSlug = slugifyApp(decodeURIComponent(slug));
  if (!cleanSlug) {
    return NextResponse.json(
      { error: "Invalid app slug." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const raw = await req.json().catch(() => null);
  const parsed = reviewSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid review payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { apps } = await getApkCollections();
  const existing = await apps.findOne({ slug: cleanSlug });
  if (!existing) {
    return NextResponse.json(
      { error: "App not found." },
      { status: 404, headers: NO_CACHE }
    );
  }

  const now = new Date();
  const { decision, note } = parsed.data;

  await apps.updateOne(
    { slug: cleanSlug },
    {
      $set: {
        approvalStatus: decision,
        approvalNote: note || null,
        approvedBy:
          decision === "approved"
            ? sess.user.username || sess.user.name || sess.user.email
            : null,
        approvedAt: decision === "approved" ? now.toISOString() : null,
        published: decision === "approved" ? true : Boolean(existing.published),
        updatedAt: now,
      },
    }
  );

  return NextResponse.json(
    {
      ok: true,
      slug: cleanSlug,
      approvalStatus: decision,
      approvalNote: note || null,
    },
    { headers: NO_CACHE }
  );
}
