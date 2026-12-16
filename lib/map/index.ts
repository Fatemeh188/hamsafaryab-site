/**
 * لایه‌ی نقشه — بخش مشترک (خالص؛ سرور، پراکسی و کلاینت هر سه می‌توانند import کنند).
 *
 * اصل «آماده‌ی اتصال»: بدون پیکربندی کامل همه‌چیز با «طرح ساده‌ی مسیر» کار می‌کند؛ نقشه‌ی واقعی فقط وقتی
 * `MAP_PROVIDER=neshan` و `NESHAN_WEB_KEY` معتبر باشد فعال می‌شود. هر خطا (کلید، شبکه، SDK) به طرح ساده برمی‌گردد.
 */

export type MapMode = "schematic" | "neshan" | "osm";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapConfig {
  mode: MapMode;
  /** کلید وب نشان؛ ذاتاً عمومی است (محدود به دامنه در پنل نشان). هرگز کلید سروری اینجا نمی‌آید. */
  webKey: string | null;
}

/** SDK رسمی نشان (mapbox-gl)، نسخه‌ی قفل‌شده روی CDN رسمی. هنگام ارتقا باید تست دستی شود. */
export const NESHAN_SDK = {
  css: "https://static.neshan.org/sdk/mapboxgl/v1.13.2/neshan-sdk/v1.1.3/index.css",
  js: "https://static.neshan.org/sdk/mapboxgl/v1.13.2/neshan-sdk/v1.1.3/index.js",
} as const;

/** میزبان‌هایی که CSP فقط در حالت فعال‌بودن نقشه باز می‌کند (فرض: دامنه‌ی رسمی نشان؛ در مستندات تأیید دستی لازم است) */
export const NESHAN_CSP = {
  style: "https://static.neshan.org",
  connect: "https://*.neshan.org",
} as const;

export const MAP_POLICY = {
  /** سقف کل فراخوانی geocode در ساعت (حفاظت از هزینه/سهمیه؛ برای هر نمونه‌ی سرور) */
  geocodePerHour: 300,
  geocodeTimeoutMs: 2500,
  maxLabelLength: 100,
  cacheTtlMs: 7 * 24 * 3_600_000,
  negativeTtlMs: 3_600_000,
  cacheMaxEntries: 500,
} as const;

/** مرکز ایران؛ نقطه‌ی مرجع الزامی سرویس جستجو */
export const IRAN_CENTER: LatLng = { lat: 32.4279, lng: 53.688 };

export const MAP_KEY_RE = /^[A-Za-z0-9._-]{8,200}$/;

/** نقطه‌ی معتبر در محدوده‌ی تقریبی ایران؛ نتایج خارج از آن (یا ۰،۰ و NaN) دور ریخته می‌شوند */
export function isPlausibleIranPoint(p: unknown): p is LatLng {
  if (!p || typeof p !== "object") return false;
  const { lat, lng } = p as Record<string, unknown>;
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && lat >= 24 && lat <= 40 && lng >= 43 && lng <= 64;
}

type Src = { MAP_PROVIDER?: string | undefined; NESHAN_WEB_KEY?: string | undefined };

/** تابع خالص: از متغیرهای محیطیِ خام (در پراکسی) یا از مقادیر Env ساخته می‌شود. ورودی نامعتبر ⇒ طرح ساده، نه خطا. */
export function mapConfigFromSource(src: Src): MapConfig {
  const key = src.NESHAN_WEB_KEY?.trim() ?? "";
  const provider = (src.MAP_PROVIDER ?? "none").trim();
  if (provider === "neshan" && MAP_KEY_RE.test(key)) return { mode: "neshan", webKey: key };
  if (provider === "osm") return { mode: "osm", webKey: null }; // رایگان، بدون کلید
  return { mode: "schematic", webKey: null };
}
