import { NextResponse } from "next/server";
import { checkDb } from "../../../../server/db/client";

export const dynamic = "force-dynamic";

/** آمادگی (readiness): اتصال به دیتابیس. در خطا فقط ۵۰۳ بدون جزئیات. */
export async function GET() {
  const ok = await checkDb().catch(() => false);
  return NextResponse.json({ status: ok ? "ready" : "unavailable" }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
