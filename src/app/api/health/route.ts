import { NextResponse } from "next/server";
import { getDb, isMongoConfigured } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { ok: true, service: "SSE APK", version: "1.0.0", db: "seed-fallback" },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return NextResponse.json(
      { ok: true, service: "SSE APK", version: "1.0.0", db: "connected" },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        service: "SSE APK",
        error: err instanceof Error ? err.message : "DB error",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
