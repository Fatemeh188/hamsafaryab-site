import { getContainer } from "../../../../../server/container";
import { json, readJson, route, HttpError } from "../../../../../server/http";
import { buildSessionCookie, getClientIp } from "../../../../../server/http/security";
import { verifyOtp } from "../../../../../server/auth/otp";
import { getMe } from "../../../../../server/users/profile";

export const dynamic = "force-dynamic";

export const POST = route(getContainer, async ({ c, request }) => {
  const body = (await readJson(request)) as { phone?: unknown; code?: unknown } | null;
  const r = await verifyOtp(c, {
    phone: body?.phone,
    code: body?.code,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent") ?? "",
  });
  if (r.status === "rate_limited") throw new HttpError(429, "RATE_LIMITED", "تعداد تلاش‌ها زیاد است. کمی بعد دوباره تلاش کنید.", { retryAfterSec: r.retryAfterSec });
  // پیام عمومی: «نادرست»، «منقضی» و «مصرف‌شده» از هم قابل تشخیص نیستند
  if (r.status === "invalid") throw new HttpError(401, "INVALID_CODE", "کد نادرست یا منقضی شده است.");
  if (r.status === "suspended") throw new HttpError(403, "ACCOUNT_SUSPENDED", "این حساب فعلاً مسدود است.");

  const me = await getMe(c, r.user.id);
  return json(
    { ok: true, isNewUser: r.isNewUser, needsOnboarding: !me?.onboardingComplete },
    { cookies: [buildSessionCookie(c.env.appEnv, r.session.token, r.session.expiresAt)] },
  );
});
