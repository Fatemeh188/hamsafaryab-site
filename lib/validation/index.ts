import { toLatinDigits } from "../i18n/digits";

export type Validated<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T,>(value: T): Validated<T> => ({ ok: true, value });
const fail = <T,>(error: string): Validated<T> => ({ ok: false, error });

/** یکسان‌سازی «ي/ك» عربی به «ی/ک» فارسی، NFC، فشرده‌سازی فاصله‌ها */
export function normalizePersianText(s: string): string {
  return s
    .normalize("NFC")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[‎‏‪-‮]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const NAME_RE = /^[\p{L}\p{M}‌]+(?: [\p{L}\p{M}‌]+)*$/u;

/** نام نمایشی: فقط حروف (فارسی/لاتین)، نیم‌فاصله و فاصله؛ ۲ تا ۴۰ نویسه. رقم و نماد ممنوع (جلوگیری از درج شماره/لینک) */
export function validateDisplayName(input: unknown): Validated<string> {
  if (typeof input !== "string") return fail("نام را وارد کنید");
  const v = normalizePersianText(input);
  if (v.length < 2) return fail("نام باید حداقل ۲ حرف باشد");
  if (v.length > 40) return fail("نام نباید بیش از ۴۰ حرف باشد");
  if (!NAME_RE.test(v)) return fail("نام فقط می‌تواند شامل حروف باشد");
  return ok(v);
}

const FIELD_RE = /^[\p{L}\p{M}‌ ()\-،]+$/u;

export function validateFieldOfStudy(input: unknown): Validated<string> {
  if (typeof input !== "string") return fail("رشته‌ی تحصیلی را وارد کنید");
  const v = normalizePersianText(input);
  if (v.length < 2) return fail("رشته‌ی تحصیلی را وارد کنید");
  if (v.length > 60) return fail("رشته‌ی تحصیلی بیش از حد طولانی است");
  if (!FIELD_RE.test(v) || !/\p{L}/u.test(v)) return fail("رشته‌ی تحصیلی فقط می‌تواند شامل حروف باشد");
  return ok(v);
}

/** شماره دانشجویی: ۶ تا ۱۴ رقم (ارقام فارسی/عربی پذیرفته و به لاتین تبدیل می‌شوند) */
export function validateStudentNumber(input: unknown): Validated<string> {
  if (typeof input !== "string") return fail("شماره دانشجویی را وارد کنید");
  const v = toLatinDigits(input).replace(/[\s‌]/g, "");
  if (!/^\d{6,14}$/.test(v)) return fail("شماره دانشجویی باید ۶ تا ۱۴ رقم باشد");
  return ok(v);
}

/**
 * کد ملی ایران: ۱۰ رقم با رقم کنترل (ارقام فارسی/عربی پذیرفته). فقط درستیِ ساختاری را می‌سنجد، نه وجود فرد را.
 */
export function validateNationalId(input: unknown): Validated<string> {
  if (typeof input !== "string") return fail("کد ملی را وارد کنید");
  const v = toLatinDigits(input).replace(/[\s‌-]/g, "");
  if (!/^\d{10}$/.test(v) || /^(\d)\1{9}$/.test(v)) return fail("کد ملی باید ۱۰ رقم معتبر باشد");
  const sum = v.slice(0, 9).split("").reduce((a, d, i) => a + Number(d) * (10 - i), 0);
  const r = sum % 11;
  const check = r < 2 ? r : 11 - r;
  if (check !== Number(v[9])) return fail("کد ملی معتبر نیست");
  return ok(v);
}

export type Gender = "female" | "male";
/** جنسیت اختیاری و خوداظهاری؛ خالی ⇒ null */
export function validateGender(input: unknown): Validated<Gender | null> {
  if (input === undefined || input === null || input === "") return ok(null);
  return input === "female" || input === "male" ? ok(input) : fail("گزینه‌ی نامعتبر");
}

export function validateOtpCode(input: unknown): Validated<string> {
  if (typeof input !== "string") return fail("کد را وارد کنید");
  const v = toLatinDigits(input).replace(/\s/g, "");
  return /^\d{6}$/.test(v) ? ok(v) : fail("کد باید ۶ رقم باشد");
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

/** مسیر بازگشت پس از ورود؛ فقط مسیر داخلی (جلوگیری از open redirect — T12) */
export function safeNextPath(next: unknown, fallback = "/"): string {
  if (typeof next !== "string") return fallback;
  if (next.length === 0 || next.length > 200) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(next)) return fallback;
  if (/%(2f|5c|00|0a|0d)/i.test(next)) return fallback; // اسلش/بک‌اسلش/کنترل رمزگذاری‌شده
  if (/^\/(api|_next)(\/|$)/.test(next)) return fallback;
  try {
    const u = new URL(next, "http://internal.invalid");
    if (u.origin !== "http://internal.invalid") return fallback;
  } catch {
    return fallback;
  }
  return next;
}
