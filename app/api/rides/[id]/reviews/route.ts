import { getContainer } from "../../../../../server/container";
import { HttpError, json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { createReview, listReviewables } from "../../../../../server/reviews/service";

export const dynamic = "force-dynamic";

/** چه کسانی را می‌توانم ارزیابی کنم؟ غیرشرکت‌کننده/سفر ناتمام/خارج از بازه ⇒ ۴۰۴ */
export const GET = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await listReviewables(c, user, params.id);
  if (!r) throw new HttpError(404, "NOT_FOUND", "ثبت نظر برای این سفر ممکن نیست.");
  return json({ reviewable: r });
});

export const POST = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await createReview(c, user, params.id, await readJson(request).catch(() => ({})));
  if (r.ok) return json({ ok: true }, { status: 201 });
  switch (r.code) {
    case "VALIDATION":
      throw new HttpError(400, "VALIDATION", "اطلاعات نامعتبر است.", { fields: r.fields });
    case "DUPLICATE":
      throw new HttpError(409, "DUPLICATE_REVIEW", "قبلاً برای این نفر نظر داده‌اید.");
    case "RATE_LIMITED":
      throw new HttpError(429, "RATE_LIMITED", "تعداد نظرهای شما از حد مجاز گذشته است.");
    case "ACCOUNT_INACTIVE":
      throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
    default:
      throw new HttpError(404, "NOT_FOUND", "ثبت نظر برای این سفر ممکن نیست.");
  }
});
