/**
 * ابزار ارقام — تنها نقطهٔ تبدیل ارقام در کل پروژه.
 * قانون: داده‌ی ماشینی (DB، API، محاسبات) همیشه ارقام لاتین؛ فقط در مرز نمایش فارسی می‌شود.
 */

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** ارقام لاتین (و هر رقم دیگر) را به ارقام فارسی تبدیل می‌کند. سایر نویسه‌ها دست‌نخورده می‌مانند. */
export function toPersianDigits(input: string | number | bigint): string {
  return String(input)
    .replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)] as string)
    .replace(/[٠-٩]/g, (d) => PERSIAN_DIGITS[ARABIC_INDIC_DIGITS.indexOf(d)] as string);
}

/**
 * ارقام فارسی و عربی-هندی را به لاتین تبدیل می‌کند (برای ورودی کاربر).
 * جداکننده‌های اعشار و هزارگان فارسی/عربی نیز به معادل لاتین نگاشت می‌شوند.
 */
export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
    .replace(/٫/g, ".") // جداکننده اعشار فارسی/عربی
    .replace(/[٬،]/g, ","); // جداکننده هزارگان و ویرگول فارسی
}

/** نام دیگر `toLatinDigits` برای خوانایی در مرز ورودی. */
export const normalizeDigits = toLatinDigits;

/**
 * عدد صحیح نامنفی را از ورودی کاربر می‌خواند. جداکننده‌های هزارگان و فاصله را نادیده می‌گیرد.
 * هر چیز دیگری (حرف، علامت منفی، اعشار) → null.
 */
export function parseIntegerInput(input: string): number | null {
  const cleaned = toLatinDigits(input).replace(/[\s,‌‏‎]/g, "");
  if (!/^\d{1,15}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isSafeInteger(n) ? n : null;
}
