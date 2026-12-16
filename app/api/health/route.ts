import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** بررسی زنده‌بودن (liveness) — بدون دسترسی به DB و بدون افشای اطلاعات */
export function GET() {
  return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
