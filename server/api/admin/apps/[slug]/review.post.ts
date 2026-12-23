import {
  defineEventHandler,
  getRouterParam,
  readBody,
  setHeader,
  setResponseStatus,
} from "h3";
import { z } from "zod";
import { getSession } from "../../../../utils/auth";
import { slugifyApp } from "../../../../utils/apps-store";
import { getApkCollections, isMongoConfigured } from "../../../../utils/mongodb";

const reviewSchema = z.object({
  decision: z.enum(["approved", "rejected", "pending"]),
  note: z.string().trim().max(500).optional().default(""),
});

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  if (!sess || !sess.user.isAdmin) {
    setResponseStatus(event, 403);
    return { error: "Only SSE Admins or Owners can approve or reject apps." };
  }

  if (!isMongoConfigured()) {
    setResponseStatus(event, 503);
    return { error: "MONGODB_URI is required to review apps." };
  }

  const slug = slugifyApp(
    decodeURIComponent(getRouterParam(event, "slug") || "")
  );
  if (!slug) {
    setResponseStatus(event, 400);
    return { error: "Valid app slug is required." };
  }

  const body = await readBody(event).catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    setResponseStatus(event, 400);
    return { error: "Invalid review payload." };
  }

  const { apps } = await getApkCollections();
  const existing = await apps.findOne({ slug });
  if (!existing) {
    setResponseStatus(event, 404);
    return { error: "App not found." };
  }

  const now = new Date();
  const reviewer = sess.user.username || sess.user.name || "SSE Admin";
  const { decision, note } = parsed.data;

  await apps.updateOne(
    { slug },
    {
      $set: {
        approvalStatus: decision,
        approvalNote: note || null,
        approvedBy: decision === "approved" ? reviewer : null,
        approvedAt: decision === "approved" ? now : null,
        published: decision === "approved" ? true : existing.published,
        updatedAt: now,
      },
    }
  );

  return {
    ok: true,
    slug,
    approvalStatus: decision,
    approvalNote: note || null,
    approvedBy: decision === "approved" ? reviewer : null,
  };
});
