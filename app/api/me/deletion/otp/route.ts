import { getContainer } from "../../../../../server/container";
import { HttpError, json, requireUser, route } from "../../../../../server/http";
import { getClientIp } from "../../../../../server/http/security";
import { requestOtpForUser } from "../../../../../server/auth/otp";

export const dynamic = "force-dynamic";

/** ارسال کد تأیید به شماره‌ی خودِ کاربر برای تأیید هویت مجدد (حذف حساب) */
export const POST = route(getContainer, async ({ c, request, log }) => {
  const user = await requireUser(c, request);
  if (user.status !== "active") throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
  const r = await requestOtpForUser(c, user, getClientIp(request));
  switch (r.status) {
    case "sent":
      return json({ ok: true, resendAfterSec: r.resendAfterSec, ...(r.devCode ? { devCode: r.devCode } : {}) }, { status: 202 });
    case "rate_limited":
      throw new HttpError(429, "RATE_LIMITED", "تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.", { retryAfterSec: r.retryAfterSec });
    case "sms_failed":
      log.error("account.otp.sms_failed");
      throw new HttpError(503, "SMS_UNAVAILABLE", "ارسال پیامک فعلاً ممکن نیست. کمی بعد دوباره تلاش کنید.");
    default:
      throw new HttpError(400, "INVALID_PHONE", "شماره‌ی حساب شما معتبر نیست.");
  }
});
