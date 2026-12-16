import { getContainer } from "../../../../server/container";
import { HttpError, json, readJson, requireUser, route } from "../../../../server/http";
import { getClientIp } from "../../../../server/http/security";
import { cancelDeletion, getDeletionStatus, requestDeletion } from "../../../../server/account/service";
import { ACCOUNT_POLICY } from "../../../../lib/account";
import { toPersianDigits } from "../../../../lib/i18n/digits";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json({ deletion: await getDeletionStatus(c, user) });
});

/** درخواست حذف: کد پیامکی + عبارت تأیید. حذف واقعی ۷ روز بعد انجام می‌شود. */
export const POST = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const body = ((await readJson(request).catch(() => ({}))) ?? {}) as { code?: unknown; confirm?: unknown };
  const r = await requestDeletion(c, user, { code: body.code, confirm: body.confirm, ip: getClientIp(request) });
  if (r.ok) return json({ scheduledAt: r.scheduledAt, graceDays: ACCOUNT_POLICY.graceDays }, { status: 202 });
  switch (r.code) {
    case "VALIDATION":
      throw new HttpError(400, "VALIDATION", "اطلاعات واردشده نامعتبر است.", { fields: r.fields });
    case "INVALID_CODE":
      throw new HttpError(400, "INVALID_CODE", "کد واردشده درست نیست یا منقضی شده است. کد تازه بگیرید.");
    case "RATE_LIMITED":
      throw new HttpError(429, "RATE_LIMITED", "تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.", { retryAfterSec: r.retryAfterSec });
    case "ACTIVE_TRIPS":
      throw new HttpError(409, "ACTIVE_TRIPS", `تا وقتی سفر یا گروه فعال دارید نمی‌توانید حساب را حذف کنید (${toPersianDigits(r.rides)} سفر، ${toPersianDigits(r.groups)} گروه). ابتدا آن‌ها را لغو یا تمام کنید.`);
    case "NOT_ALLOWED":
      throw new HttpError(403, "NOT_ALLOWED", "حذف حساب برای این حساب فعلاً ممکن نیست (حساب تعلیق‌شده یا دارای نقش ناظر/مدیر).");
    default:
      throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
  }
});

/** لغو حذف در مهلت پشیمانی */
export const DELETE = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json({ cancelled: await cancelDeletion(c, user) });
});
