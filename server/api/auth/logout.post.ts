import { defineEventHandler, deleteCookie } from "h3";
import { OAUTH_STATE_COOKIE, SESSION_COOKIE } from "../../utils/auth";

export default defineEventHandler((event) => {
  deleteCookie(event, SESSION_COOKIE, { path: "/" });
  deleteCookie(event, OAUTH_STATE_COOKIE, { path: "/" });
  return { ok: true };
});
