import { defineEventHandler, setHeader } from "h3";
import { getDb, isMongoConfigured } from "../utils/mongodb";

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");
  if (!isMongoConfigured()) {
    return { ok: true, service: "SSE Store", version: "3.0.0", db: "seed-fallback" };
  }
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return { ok: true, service: "SSE Store", version: "3.0.0", db: "connected" };
  } catch (err) {
    return {
      ok: false,
      service: "SSE Store",
      version: "3.0.0",
      db: "error",
      error: err instanceof Error ? err.message : "DB check failed",
    };
  }
});
