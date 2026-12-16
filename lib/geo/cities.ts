import { toLatinDigits } from "../i18n/digits";

/**
 * تشخیص نوع سفر (داخل‌شهری / بین‌شهری) از روی متن مبدأ و مقصد.
 * مدل داده‌ی سفر «شهر» جدا ندارد؛ پس نام شهر را از داخل متن آزاد پیدا می‌کنیم.
 * قاعده:
 *  - هر دو سمت شهر مشخص و یکی ⇒ داخل‌شهری
 *  - هر دو سمت شهر مشخص و متفاوت ⇒ بین‌شهری
 *  - غیر از این (مثلاً یک سمت شهر ندارد) ⇒ نامشخص (حدس نمی‌زنیم)
 */
export const IRAN_CITIES = [
  "تهران", "کرج", "مشهد", "اصفهان", "شیراز", "تبریز", "قم", "اهواز", "رشت", "ساری", "سمنان", "شاهرود", "دامغان", "گرمسار",
  "یزد", "کرمان", "زنجان", "قزوین", "همدان", "اراک", "ارومیه", "کرمانشاه", "بوشهر", "بندرعباس", "گرگان", "گنبد کاووس",
  "سنندج", "ایلام", "خرم‌آباد", "شهرکرد", "یاسوج", "بیرجند", "بجنورد", "اردبیل", "زاهدان", "سمیرم", "کاشان", "نجف‌آباد",
  "اسلامشهر", "ورامین", "شهریار", "پردیس", "ملارد", "کیش", "قشم", "چالوس", "نوشهر", "بابل", "آمل", "بابلسر", "لاهیجان",
  "انزلی", "سبزوار", "نیشابور", "تربت حیدریه", "ساوه", "خوی", "مراغه", "مهاباد", "بروجرد", "دزفول", "آبادان", "ماهشهر",
  "رفسنجان", "سیرجان", "جهرم", "مرودشت", "کازرون", "ابرکوه", "میبد", "اردکان", "طبس", "قوچان", "آران و بیدگل",
] as const;

const fold = (s: string): string =>
  toLatinDigits(s)
    .normalize("NFC")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإٱ]/g, "ا")
    .replace(/[\s‌‍]+/g, "")
    .toLowerCase();

const CITY_INDEX: ReadonlyMap<string, string> = new Map(IRAN_CITIES.map((c) => [fold(c), c]));

/** کلمه‌ها: جداکردن با فاصله، نیم‌فاصله، ویرگول، خط تیره و نشانه‌ها (نه با حذف فاصله ⇒ «قم» در «قمصر» پیدا نمی‌شود) */
const words = (label: string): string[] =>
  toLatinDigits(label)
    .normalize("NFC")
    .split(/[\s‌‍,،؛;:\-–—/\\|()«»"'.]+/)
    .filter(Boolean);

/** نام شهر را از متن مبدأ/مقصد پیدا می‌کند؛ اگر نبود null. اگر چند شهر بود، آخرین (مثلاً «دانشگاه سمنان، تهران» ⇒ تهران) */
export function findCity(label: string): string | null {
  const w = words(label);
  let found: string | null = null;
  for (let i = 0; i < w.length; i++) {
    for (let len = Math.min(3, w.length - i); len >= 1; len--) {
      const hit = CITY_INDEX.get(fold(w.slice(i, i + len).join("")));
      if (hit) {
        found = hit;
        i += len - 1;
        break;
      }
    }
  }
  return found;
}

export type RideScope = "intracity" | "intercity" | "unknown";

export function rideScope(originLabel: string, destLabel: string): RideScope {
  const a = findCity(originLabel);
  const b = findCity(destLabel);
  if (!a || !b) return "unknown";
  return a === b ? "intracity" : "intercity";
}

export const SCOPE_LABELS: Record<RideScope, string> = { intracity: "داخل‌شهری", intercity: "بین‌شهری", unknown: "" };

export type ScopeFilter = "all" | "city" | "intercity";
export const matchesScope = (scope: RideScope, f: ScopeFilter): boolean =>
  f === "all" || (f === "city" ? scope === "intracity" : scope === "intercity");
