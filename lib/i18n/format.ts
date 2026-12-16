import { toPersianDigits } from "./digits";

/** جداکننده هزارگان فارسی (٬) و جداکننده اعشار (٫) */
const THOUSANDS = "٬";
const DECIMAL = "٫";

function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, THOUSANDS);
}

/**
 * قالب‌بندی عدد با ارقام فارسی و جداکننده هزارگان.
 * بدون وابستگی به ICU تا نتیجه در همه محیط‌ها یکسان باشد.
 */
export function formatNumber(value: number, opts: { maxFractionDigits?: number; group?: boolean } = {}): string {
  if (!Number.isFinite(value)) return "—";
  const { maxFractionDigits = 0, group = true } = opts;
  const negative = value < 0;
  const fixed = Math.abs(value).toFixed(maxFractionDigits);
  const [intPart = "0", fracRaw] = fixed.split(".");
  const frac = fracRaw ? fracRaw.replace(/0+$/, "") : "";
  const body = (group ? groupThousands(intPart) : intPart) + (frac ? DECIMAL + frac : "");
  // علامت منفی با LRM/RLM اشتباه نشود؛ از «−» (U+2212) استفاده می‌شود.
  return toPersianDigits((negative ? "−" : "") + body);
}

/** مبلغ به تومان (عدد صحیح). مثال: ۱٬۰۵۰٬۰۰۰ تومان */
export function formatToman(amount: number): string {
  if (!Number.isInteger(amount)) throw new RangeError("مبلغ باید عدد صحیح (تومان) باشد");
  return `${formatNumber(amount)} تومان`;
}

/** امتیاز با یک رقم اعشار: ۴٫۸ */
export function formatRating(value: number): string {
  return formatNumber(value, { maxFractionDigits: 1, group: false });
}

/** درصد: ۴۰٪ */
export function formatPercent(value: number): string {
  return `${formatNumber(value, { maxFractionDigits: 0, group: false })}٪`;
}

/**
 * شماره موبایل ملی برای نمایش: ۰۹۱۲ ۳۴۵ ۶۷۸۹
 * ورودی E.164 (+989123456789) یا ملی (09123456789).
 * نکته: در UI حتماً داخل عنصر با `dir="ltr"` یا `<bdi>` قرار گیرد.
 */
export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  let national: string | null = null;
  if (digits.length === 12 && digits.startsWith("98")) national = "0" + digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) national = digits;
  else if (digits.length === 10 && digits.startsWith("9")) national = "0" + digits;
  if (!national) return toPersianDigits(phone);
  return toPersianDigits(`${national.slice(0, 4)} ${national.slice(4, 7)} ${national.slice(7)}`);
}

/** تعداد با واحد: «۳ صندلی» (فارسی بدون جمع‌بندی دستوری) */
export function formatCount(value: number, unit: string): string {
  return `${formatNumber(value)} ${unit}`;
}
