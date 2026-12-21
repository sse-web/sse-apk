import { defineEventHandler, getRouterParam, sendRedirect } from "h3";
import { getAppBaseUrl } from "../../../utils/auth";

export default defineEventHandler((event) => {
  const slug = decodeURIComponent(getRouterParam(event, "slug") || "");
  const releaseId = decodeURIComponent(getRouterParam(event, "releaseId") || "");
  const target = new URL("/api/download", getAppBaseUrl(event));
  target.searchParams.set("app", slug);
  target.searchParams.set("release", releaseId);
  return sendRedirect(event, target.toString(), 307);
});
