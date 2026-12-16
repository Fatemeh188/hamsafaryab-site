import { getContainer } from "../../../server/container";
import { HttpError, json, readJson, requireUser, route } from "../../../server/http";
import { searchPublicRides } from "../../../server/rides/public";
import { createRide, listMyRides } from "../../../server/rides/service";

export const dynamic = "force-dynamic";

/** جستجوی عمومی (مهمان هم می‌تواند)؛ `?mine=1` ⇒ سفرهای خودِ راننده (نیازمند ورود) */
export const GET = route(getContainer, async ({ c, request }) => {
  const sp = new URL(request.url).searchParams;
  if (sp.get("mine") === "1") {
    const user = await requireUser(c, request);
    return json({ rides: await listMyRides(c, user.id) });
  }
  const r = await searchPublicRides(c, sp);
  if (!r.ok) throw new HttpError(400, "VALIDATION", "پارامترهای جستجو نامعتبر است.", { fields: r.fields });
  return json({ rides: r.rides, total: r.total, page: r.page, pageSize: r.pageSize });
});

export const POST = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request); // راننده فقط از نشست؛ driverId هرگز از بدنه خوانده نمی‌شود
  const r = await createRide(c, user, await readJson(request));
  if (r.ok) return json({ ride: r.ride }, { status: 201 });
  switch (r.code) {
    case "VALIDATION":
      throw new HttpError(400, "VALIDATION", "اطلاعات سفر نامعتبر است.", { fields: r.fields });
    case "NOT_VERIFIED":
      throw new HttpError(403, "NOT_VERIFIED", "برای ثبت سفر باید دانشجو بودن شما تأیید شده باشد.");
    case "ACCOUNT_INACTIVE":
      throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
    case "RATE_LIMITED":
      throw new HttpError(429, "RATE_LIMITED", "امروز تعداد زیادی سفر ثبت کرده‌اید. فردا دوباره تلاش کنید.");
    case "OVERLAP":
      throw new HttpError(409, "RIDE_OVERLAP", "در این بازه‌ی زمانی (۲ ساعت) سفر دیگری ثبت کرده‌اید.");
    case "TOO_MANY_ACTIVE":
      throw new HttpError(409, "TOO_MANY_ACTIVE", "حداکثر ۱۰ سفر فعال می‌توانید داشته باشید.");
  }
});
