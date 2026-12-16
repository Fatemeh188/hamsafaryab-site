import { findCity } from "./cities";

/**
 * مسیرهای پیشنهادی بر اساس دانشگاه/شهر کاربر (منطق خالص؛ بدون React و بدون پایگاه‌داده).
 * قاعده:
 *  - بین‌شهری: یک سمت مسیر همیشه شهر کاربر است (رفتن از شهر او یا آمدن به شهر او).
 *  - داخل‌شهری: یک سمت مسیر همیشه دانشگاه یا یکی از خوابگاه‌ها/نقطه‌های دانشگاه است.
 * فقط نقطه‌هایی که قطعی‌اند نوشته شده‌اند (نام شهر، خوابگاه‌ها و نقطه‌هایی که صاحب پروژه تأیید کرده)؛ برای بقیه‌ی دانشگاه‌ها
 * فقط «دانشگاه ↔ ترمینال مسافربری» که در هر شهری معنا دارد.
 */
export interface SuggestedRoute {
  /** متن جستجو برای مبدأ/مقصد (بدون نام شهر تا با برچسب سفرها تطبیق بخورد) */
  from: string;
  to: string;
  scope: "city" | "intercity";
}

export interface CampusInfo {
  /** نقطه‌های داخل دانشگاه (سردر، خوابگاه‌ها) */
  campus: string[];
  /** نقطه‌های مهم شهر */
  town: string[];
  /** شهرهای نزدیک/پرتردد برای سفر بین‌شهری */
  nearby: string[];
}

const DEFAULT_HUBS = ["تهران", "اصفهان", "مشهد", "قم", "شیراز", "تبریز"];

/** اطلاعات تأییدشده‌ی دانشگاه‌ها؛ کلید = بخشی از نام دانشگاه (پس از نرمال‌سازی ساده) */
const CAMPUSES: Array<{ match: string; info: CampusInfo }> = [
  {
    match: "دانشگاهسمنان",
    info: {
      campus: ["سردر اصلی دانشگاه", "خوابگاه فرزانگان", "خوابگاه فرهیختگان"],
      town: ["میدان مشاهیر", "پاساژ ققنوس", "ایستگاه راه‌آهن"],
      nearby: ["تهران", "مشهد", "قم", "شاهرود", "اصفهان"],
    },
  },
];

const fold = (s: string): string => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, "");

export function campusInfoFor(universityName: string, city: string): CampusInfo {
  const n = fold(universityName);
  const hit = CAMPUSES.find((c) => n.includes(c.match));
  if (hit) return hit.info;
  return { campus: [universityName], town: ["ترمینال مسافربری"], nearby: DEFAULT_HUBS.filter((h) => h !== city) };
}

/** شهر کاربر: ستون شهر دانشگاه؛ اگر نبود از نام دانشگاه */
export function userCity(universityName: string, universityCity: string | null): string | null {
  return universityCity?.trim() || findCity(universityName);
}

export function suggestedRoutes(universityName: string, universityCity: string | null, limit = 4): { intercity: SuggestedRoute[]; city: SuggestedRoute[]; cityName: string } | null {
  const city = userCity(universityName, universityCity);
  if (!city) return null;
  const info = campusInfoFor(universityName, city);
  const others = info.nearby.filter((h) => h !== city);

  // بین‌شهری: نیمی رفتن از شهر کاربر، نیمی آمدن به شهر کاربر؛ همیشه یک سمت = شهر کاربر
  const intercity: SuggestedRoute[] = [];
  for (let i = 0; i < others.length && intercity.length < limit; i++) {
    const other = others[i]!;
    intercity.push(i % 2 === 0 ? { from: city, to: other, scope: "intercity" } : { from: other, to: city, scope: "intercity" });
  }

  // داخل‌شهری: یک سمت دانشگاه/خوابگاه، سمت دیگر نقطه‌ی شهری (و برعکس)
  const cityRoutes: SuggestedRoute[] = [];
  const places = info.town;
  for (let i = 0; i < info.campus.length && cityRoutes.length < limit; i++) {
    const c = info.campus[i]!;
    const t = places[i % places.length]!;
    cityRoutes.push(i % 2 === 0 ? { from: c, to: t, scope: "city" } : { from: t, to: c, scope: "city" });
  }
  // اگر هنوز جا بود، برگشتِ مسیرهای بالا
  for (const r of [...cityRoutes]) {
    if (cityRoutes.length >= limit) break;
    cityRoutes.push({ from: r.to, to: r.from, scope: "city" });
  }
  return { intercity, city: cityRoutes, cityName: city };
}
