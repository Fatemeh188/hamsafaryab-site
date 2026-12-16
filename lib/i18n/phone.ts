import { toLatinDigits } from "./digits";

/**
 * نرمال‌سازی شماره موبایل ایران به E.164 (+989XXXXXXXXX).
 *
 * فرمت‌های پذیرفته‌شده (ارقام فارسی/عربی/لاتین، با فاصله، خط تیره، نقطه یا پرانتز):
 *   09123456789 · 9123456789 · +989123456789 · 989123456789 · 00989123456789
 *
 * شماره‌های غیرموبایل، بین‌المللی و نامعتبر → null. (فقط ایران؛ فرض D-قفل‌نشده #۳)
 * توجه: شماره‌ی موبایل به‌تنهایی اثبات دانشجوبودن نیست.
 */
export function normalizeIranMobile(input: string): string | null {
  let s = toLatinDigits(input).replace(/[\s\-().‌‎‏]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (!/^\d+$/.test(s)) return null;

  let national: string;
  if (s.startsWith("0098")) national = s.slice(4);
  else if (s.length === 12 && s.startsWith("98")) national = s.slice(2);
  else if (s.length === 11 && s.startsWith("0")) national = s.slice(1);
  else national = s;

  return /^9\d{9}$/.test(national) ? `+98${national}` : null;
}
