import { defineEventHandler, readBody, setHeader, setResponseStatus } from "h3";
import { z } from "zod";
import { getSession } from "../../utils/auth";
import {
  getDeveloperOrgByOwner,
  upsertDeveloperOrg,
} from "../../utils/orgs-store";
import { isMongoConfigured } from "../../utils/mongodb";

const orgSchema = z.object({
  name: z.string().trim().min(2, "Organization name must be at least 2 characters.").max(80),
  slug: z.string().trim().max(64).optional(),
  description: z.string().trim().max(600).optional().default(""),
  websiteUrl: z.string().trim().url().optional().or(z.literal("")),
  githubUrl: z.string().trim().url().optional().or(z.literal("")),
  logo: z
    .string()
    .trim()
    .max(350_000)
    .refine(
      (val) =>
        val === "" ||
        /^https?:\/\//i.test(val) ||
        /^data:image\/(png|webp|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(val),
      { message: "Logo must be an https:// URL or PNG/WebP/JPG image." }
    )
    .optional()
    .default(""),
});

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  if (!sess) {
    setResponseStatus(event, 401);
    return { error: "Sign in with your SSE Account to access Studio." };
  }

  const method = event.method.toUpperCase();

  if (method === "GET") {
    const organization = await getDeveloperOrgByOwner(sess.user.sub);
    return {
      organization,
      isAdmin: sess.user.isAdmin,
      mongoConfigured: isMongoConfigured(),
    };
  }

  if (method === "POST" || method === "PATCH") {
    if (!isMongoConfigured()) {
      setResponseStatus(event, 503);
      return { error: "MONGODB_URI is required to save your organization." };
    }
    const body = await readBody(event).catch(() => null);
    const parsed = orgSchema.safeParse(body);
    if (!parsed.success) {
      setResponseStatus(event, 400);
      return {
        error: "Invalid organization details.",
        details: parsed.error.flatten().fieldErrors,
      };
    }

    try {
      const organization = await upsertDeveloperOrg(sess.user, parsed.data);
      return { ok: true, organization };
    } catch (err: unknown) {
      setResponseStatus(event, 409);
      return {
        error: err instanceof Error ? err.message : "Could not save organization.",
      };
    }
  }

  setResponseStatus(event, 405);
  return { error: "Method not allowed." };
});
