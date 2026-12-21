import { defineEventHandler, setHeader } from "h3";
import { getAccountsBaseUrl, getSession } from "../utils/auth";

export default defineEventHandler((event) => {
  setHeader(event, "Cache-Control", "no-store");
  const sess = getSession(event);
  return {
    authenticated: Boolean(sess),
    user: sess?.user || null,
    isAdmin: Boolean(sess?.user?.isAdmin),
    accountsUrl: getAccountsBaseUrl(),
  };
});
