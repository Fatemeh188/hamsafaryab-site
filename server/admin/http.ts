import { HttpError } from "../http";
import type { AdminResult } from "./service";

/** نگاشت نتیجه‌ی سرویس ادمین. غیرمجاز/ناموجود ⇒ همیشه ۴۰۴ (وجود پنل فاش نمی‌شود) */
export function unwrap<T>(r: AdminResult<T>): T {
  if (r.ok) return r.value;
  if (r.code === "VALIDATION") throw new HttpError(400, "VALIDATION", "اطلاعات نامعتبر است.", { fields: r.fields });
  if (r.code === "CONFLICT") throw new HttpError(409, "CONFLICT", "وضعیت فعلی اجازه‌ی این اقدام را نمی‌دهد.");
  if (r.code === "FORBIDDEN") throw new HttpError(403, "FORBIDDEN", "این اقدام برای شما مجاز نیست.");
  throw new HttpError(404, "NOT_FOUND", "پیدا نشد.");
}
