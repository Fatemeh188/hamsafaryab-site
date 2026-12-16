import { getContainer } from "../../../server/container";
import { HttpError, json, readJson, requireUser, route } from "../../../server/http";
import { createReport } from "../../../server/reports/service";

export const dynamic = "force-dynamic";

export const POST = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const r = await createReport(c, user, await readJson(request).catch(() => ({})));
  if (r.ok) return json({ ok: true }, { status: 201 });
  switch (r.code) {
    case "VALIDATION":
      throw new HttpError(400, "VALIDATION", "اطلاعات نامعتبر است.", { fields: r.fields });
    case "DUPLICATE":
      throw new HttpError(409, "DUPLICATE_REPORT", "گزارش باز قبلی شما برای این مورد در حال بررسی است.");
    case "SELF":
      throw new HttpError(409, "SELF_REPORT", "نمی‌توانید خودتان را گزارش کنید.");
    case "RATE_LIMITED":
      throw new HttpError(429, "RATE_LIMITED", "تعداد گزارش‌های شما از حد مجاز گذشته است.");
    case "ACCOUNT_INACTIVE":
      throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
    default:
      throw new HttpError(404, "NOT_FOUND", "مورد گزارش پیدا نشد.");
  }
});
