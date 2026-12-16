import { getContainer } from "../../../../../server/container";
import { HttpError, json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { createRequest, listRequestsForDriver } from "../../../../../server/requests/service";

export const dynamic = "force-dynamic";
type P = { id: string };

/** فقط راننده‌ی سفر؛ دیگران ۴۰۴ */
export const GET = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const items = await listRequestsForDriver(c, user.id, params.id);
  if (!items) throw new HttpError(404, "NOT_FOUND", "سفر پیدا نشد.");
  return json({ requests: items });
});

export const POST = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await createRequest(c, user, params.id, await readJson(request).catch(() => ({})));
  if (r.ok) return json({ request: r.request }, { status: 201 });
  switch (r.code) {
    case "VALIDATION":
      throw new HttpError(400, "VALIDATION", "اطلاعات درخواست نامعتبر است.", { fields: r.fields });
    case "NOT_FOUND":
      throw new HttpError(404, "NOT_FOUND", "سفر پیدا نشد.");
    case "NOT_VERIFIED":
      throw new HttpError(403, "NOT_VERIFIED", "برای درخواست باید دانشجو بودن شما تأیید شده باشد.");
    case "ACCOUNT_INACTIVE":
      throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
    case "OWN_RIDE":
      throw new HttpError(409, "OWN_RIDE", "نمی‌توانید به سفر خودتان درخواست بدهید.");
    case "RIDE_FULL":
      throw new HttpError(409, "RIDE_FULL", "ظرفیت این سفر تکمیل است.");
    case "DUPLICATE":
      throw new HttpError(409, "DUPLICATE_REQUEST", "برای این سفر قبلاً درخواست داده‌اید.");
    case "WOMEN_ONLY":
      throw new HttpError(403, "WOMEN_ONLY", "این سفر ویژه‌ی بانوان است و شما شامل آن نمی‌شوید.");
    case "SEAT_TAKEN":
      throw new HttpError(409, "SEAT_TAKEN", "این صندلی قبلاً برای مسافر دیگری تأیید شده است؛ صندلی دیگری انتخاب کنید.");
    case "DECLINED":
      throw new HttpError(409, "DECLINED", "راننده درخواست شما را برای این سفر رد کرده است.");
    case "TOO_MANY_PENDING":
      throw new HttpError(409, "TOO_MANY_PENDING", "حداکثر ۵ درخواست در انتظار می‌توانید داشته باشید.");
    case "RATE_LIMITED":
      throw new HttpError(429, "RATE_LIMITED", "امروز تعداد زیادی درخواست داده‌اید.");
  }
});
