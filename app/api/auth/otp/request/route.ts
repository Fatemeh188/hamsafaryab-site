import { getContainer } from "../../../../../server/container";
import { json, readJson, route, HttpError } from "../../../../../server/http";
import { getClientIp } from "../../../../../server/http/security";
import { requestOtp } from "../../../../../server/auth/otp";

export const dynamic = "force-dynamic";

export const POST = route(getContainer, async ({ c, request, log }) => {
  const body = (await readJson(request)) as { phone?: unknown } | null;
  const r = await requestOtp(c, { phone: body?.phone, ip: getClientIp(request) });
  switch (r.status) {
    case "sent":
      return json({ ok: true, resendAfterSec: r.resendAfterSec, ...(r.devCode ? { devCode: r.devCode } : {}) }, { status: 202 });
    case "invalid_phone":
      throw new HttpError(400, "INVALID_PHONE", "شماره موبایل معتبر نیست. شماره را به‌صورت ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.");
    case "rate_limited":
      throw new HttpError(429, "RATE_LIMITED", "تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.", { retryAfterSec: r.retryAfterSec });
    case "sms_failed":
      log.error("otp.request.sms_failed");
      throw new HttpError(503, "SMS_UNAVAILABLE", "ارسال پیامک فعلاً ممکن نیست. کمی بعد دوباره تلاش کنید.");
  }
});
