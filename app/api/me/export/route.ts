import { getContainer } from "../../../../server/container";
import { HttpError, requireUser, route } from "../../../../server/http";
import { buildDataExport } from "../../../../server/account/service";

export const dynamic = "force-dynamic";

/** دانلود داده‌های خودِ کاربر (JSON). هویت فقط از نشست؛ حداکثر ۳ بار در روز. */
export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const r = await buildDataExport(c, user);
  if (!r.ok) {
    if (r.code === "RATE_LIMITED") throw new HttpError(429, "RATE_LIMITED", "امروز چند بار داده‌هایتان را دریافت کرده‌اید؛ فردا دوباره تلاش کنید.");
    throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
  }
  return new Response(JSON.stringify(r.data, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="hamsafaryab-my-data.json"',
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
