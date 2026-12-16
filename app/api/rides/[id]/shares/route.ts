import { getContainer } from "../../../../../server/container";
import { HttpError, json, requireUser, routeWithParams } from "../../../../../server/http";
import { createShare, revokeMyShares } from "../../../../../server/shares/service";
import { SHARE_POLICY } from "../../../../../lib/share";
import { toPersianDigits } from "../../../../../lib/i18n/digits";

export const dynamic = "force-dynamic";
type P = { id: string };

/** ساخت لینک اشتراک؛ توکن فقط همین یک‌بار در پاسخ می‌آید. غیرشرکت‌کننده/سفر بسته ⇒ ۴۰۴. */
export const POST = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await createShare(c, user, params.id);
  if (r.ok) return json({ path: r.path, expiresAt: r.expiresAt, active: r.active }, { status: 201 });
  switch (r.code) {
    case "ACCOUNT_INACTIVE":
      throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
    case "TOO_MANY":
      throw new HttpError(409, "TOO_MANY_SHARES", `حداکثر ${toPersianDigits(SHARE_POLICY.maxActivePerRide)} لینک فعال برای هر سفر دارید؛ ابتدا اشتراک را متوقف کنید.`);
    case "RATE_LIMITED":
      throw new HttpError(429, "RATE_LIMITED", "تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.");
    default:
      throw new HttpError(404, "NOT_FOUND", "اشتراک‌گذاری برای این سفر ممکن نیست.");
  }
});

/** توقف اشتراک: همه‌ی لینک‌های فعال خود شما برای این سفر بسته می‌شود */
export const DELETE = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  return json(await revokeMyShares(c, user, params.id));
});
