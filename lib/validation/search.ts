import { toLatinDigits } from "../i18n/digits";
import { RIDE_TZ, parseTime, zonedPartsToInstant } from "../calendar";
import { normalizePersianText } from "./index";
import { parseIntLike, VEHICLE_CATEGORIES } from "./rides";
import type { VehicleCategory } from "../../server/auth/ports";

export const SEARCH_PAGE_SIZE = 10;
export const SEARCH_MAX_PAGE = 50;

/** نرمال‌سازی برای تطبیق: یکسان‌سازی ی/ک، حذف فاصله/نیم‌فاصله، حروف کوچک */
export function normalizeForSearch(s: string): string {
  return normalizePersianText(toLatinDigits(s)).replace(/[\s‌]/g, "").toLowerCase();
}

export interface ParsedSearch {
  origin?: string;
  dest?: string;
  from?: Date;
  to?: Date;
  minSeats: number;
  minFare?: number;
  maxFare?: number;
  category?: VehicleCategory;
  /** بازه‌ی ساعت حرکت (دقیقه از نیمه‌شب، وقت تهران؛ هر دو سر بازند) */
  timeFrom?: number;
  timeTo?: number;
  /** فقط سفرهای ویژه‌ی بانوان / فقط «اقتصادی» */
  womenOnly?: boolean;
  economyOnly?: boolean;
  sort: "soonest" | "cheapest" | "priciest";
  scope: "all" | "city" | "intercity";
  page: number;
  limit: number;
}

export type SearchParse = { ok: true; value: ParsedSearch } | { ok: false; fields: Record<string, string> };

const get = (sp: URLSearchParams, k: string): string | undefined => {
  const v = sp.get(k);
  return v === null || v.trim() === "" ? undefined : v;
};

/** پارامترهای جستجو (عمومی ⇒ ورودی کاملاً غیرقابل‌اعتماد). نامعتبر ⇒ ۴۰۰ با پیام فیلد. */
export function parseSearchParams(sp: URLSearchParams): SearchParse {
  const fields: Record<string, string> = {};
  const out: ParsedSearch = { minSeats: 1, sort: "soonest", scope: "all", page: 1, limit: SEARCH_PAGE_SIZE };

  for (const [key, prop] of [["origin", "origin"], ["destination", "dest"]] as const) {
    const v = get(sp, key);
    if (v === undefined) continue;
    if (v.length > 60) fields[key] = "متن جستجو بیش از حد طولانی است";
    else {
      const n = normalizeForSearch(v);
      if (n.length > 0) out[prop] = n;
    }
  }

  const date = get(sp, "date");
  if (date !== undefined) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toLatinDigits(date).trim());
    if (!m) fields.date = "تاریخ نامعتبر است";
    else {
      const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const probe = new Date(Date.UTC(y, mo - 1, d));
      const start = zonedPartsToInstant({ year: y, month: mo, day: d, hour: 0, minute: 0 }, RIDE_TZ);
      if (probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d || !start) fields.date = "تاریخ نامعتبر است";
      else {
        out.from = start;
        out.to = new Date(start.getTime() + 86_400_000);
      }
    }
  }

  const num = (key: string, min: number, max: number, msg: string): number | undefined => {
    const v = get(sp, key);
    if (v === undefined) return undefined;
    const n = parseIntLike(v);
    if (n === null || n < min || n > max) {
      fields[key] = msg;
      return undefined;
    }
    return n;
  };
  out.minSeats = num("seats", 1, 7, "تعداد صندلی نامعتبر است") ?? 1;
  out.minFare = num("minFare", 0, 5_000_000, "حداقل قیمت نامعتبر است");
  out.maxFare = num("maxFare", 1, 5_000_000, "سقف قیمت نامعتبر است");
  if (out.minFare !== undefined && out.maxFare !== undefined && out.minFare > out.maxFare) fields.maxFare = "سقف قیمت باید از حداقل بیشتر باشد";
  out.limit = num("limit", 1, 20, "تعداد نتایج باید بین ۱ تا ۲۰ باشد") ?? SEARCH_PAGE_SIZE;
  out.page = num("page", 1, SEARCH_MAX_PAGE, "شماره‌ی صفحه نامعتبر است") ?? 1;

  if (get(sp, "women") === "1") out.womenOnly = true;
  if (get(sp, "economy") === "1") out.economyOnly = true;
  for (const [key, prop] of [["timeFrom", "timeFrom"], ["timeTo", "timeTo"]] as const) {
    const v = get(sp, key);
    if (v === undefined) continue;
    const t = parseTime(v);
    if (!t) fields[key] = "ساعت نامعتبر است";
    else out[prop] = t.hh * 60 + t.mm;
  }
  if (out.timeFrom !== undefined && out.timeTo !== undefined && out.timeFrom > out.timeTo) fields.timeTo = "ساعت پایان باید بعد از ساعت شروع باشد";

  const cat = get(sp, "category");
  if (cat !== undefined) {
    if ((VEHICLE_CATEGORIES as readonly string[]).includes(cat)) out.category = cat as VehicleCategory;
    else fields.category = "نوع خودرو نامعتبر است";
  }
  const sort = get(sp, "sort");
  if (sort !== undefined) {
    if (sort === "soonest" || sort === "cheapest" || sort === "priciest") out.sort = sort;
    else fields.sort = "مرتب‌سازی نامعتبر است";
  }
  const scope = get(sp, "scope");
  if (scope !== undefined) {
    if (scope === "all" || scope === "city" || scope === "intercity") out.scope = scope;
    else fields.scope = "نوع سفر نامعتبر است";
  }
  return Object.keys(fields).length > 0 ? { ok: false, fields } : { ok: true, value: out };
}
