import { toLatinDigits } from "../i18n/digits";
import { RIDE_TZ, zonedPartsToInstant } from "../calendar";
import { normalizePersianText, type Validated } from "./index";

const ok = <T,>(value: T): Validated<T> => ({ ok: true, value });
const fail = <T,>(error: string): Validated<T> => ({ ok: false, error });

export const RIDE_POLICY = {
  minFare: 10_000,
  maxFare: 5_000_000,
  fareStep: 1_000,
  maxSeatsPerRide: 7,
  minLeadMinutes: 30,
  maxLeadDays: 60,
  /** حداقل فاصله‌ی دو سفر فعال یک راننده */
  minGapMinutes: 120,
  maxActivePerDriver: 10,
  createsPerDay: 10,
  maxVehiclesPerUser: 3,
} as const;

export const VEHICLE_CATEGORIES = ["sedan", "economy", "luxury"] as const;
export const VEHICLE_CATEGORY_LABELS: Record<(typeof VEHICLE_CATEGORIES)[number], string> = { sedan: "سواری", economy: "اقتصادی", luxury: "لوکس" };

// حروف مجاز پلاک ایران
const PLATE_LETTERS = "اباپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی";
const PLATE_RE = new RegExp(`^(\\d{2})([${PLATE_LETTERS}])(\\d{3})(\\d{2})$`);

/** پلاک ایران «۱۲ ب ۳۴۵ - ۶۷» → قالب استاندارد «12ب34567»؛ نامعتبر ⇒ خطا */
export function validatePlate(input: unknown): Validated<{ canonical: string; last2: string; pretty: string }> {
  if (typeof input !== "string") return fail("پلاک را وارد کنید");
  // «الف» در پلاک یک حرف است و به «ا» یکسان می‌شود
  const v = normalizePersianText(toLatinDigits(input)).replace(/الف/g, "ا").replace(/[\s\-‌_]/g, "");
  const m = PLATE_RE.exec(v);
  if (!m) return fail("پلاک معتبر نیست. نمونه: ۱۲ ب ۳۴۵ - ۶۷");
  const [, a, letter, b, code] = m as unknown as [string, string, string, string, string];
  return ok({ canonical: `${a}${letter}${b}${code}`, last2: code, pretty: `${a} ${letter} ${b} - ${code}` });
}

const TEXT_RE = /^[\p{L}\p{M}\p{N}‌ ()\-،./]+$/u;

function validateLabel(input: unknown, what: string, min = 2, max = 60): Validated<string> {
  if (typeof input !== "string") return fail(`${what} را وارد کنید`);
  const v = normalizePersianText(input);
  if (v.length < min) return fail(`${what} را وارد کنید`);
  if (v.length > max) return fail(`${what} بیش از حد طولانی است`);
  if (!TEXT_RE.test(v) || !/\p{L}/u.test(v)) return fail(`${what} فقط می‌تواند شامل حروف، رقم و فاصله باشد`);
  return ok(v);
}
export const validatePlaceLabel = (i: unknown, what: string) => validateLabel(i, what);

export function validateMakeModel(i: unknown): Validated<string> {
  return validateLabel(i, "مدل خودرو", 2, 40);
}
export function validateColor(i: unknown): Validated<string> {
  const r = validateLabel(i, "رنگ خودرو", 2, 20);
  return r.ok && /\d/.test(r.value) ? fail("رنگ خودرو نباید شامل رقم باشد") : r;
}

/** سال ساخت شمسی (۱۳۶۰ تا سال جاری+۱) */
export function validateVehicleYear(i: unknown, currentJalaliYear: number): Validated<number> {
  const n = typeof i === "number" ? i : typeof i === "string" ? Number(toLatinDigits(i).trim()) : NaN;
  if (!Number.isInteger(n) || n < 1360 || n > currentJalaliYear + 1) return fail(`سال ساخت (شمسی) باید بین ۱۳۶۰ و ${currentJalaliYear + 1} باشد`);
  return ok(n);
}

export function validateSeatCapacity(i: unknown): Validated<number> {
  const n = parseIntLike(i);
  return n !== null && n >= 2 && n <= 8 ? ok(n) : fail("ظرفیت خودرو (با راننده) باید بین ۲ تا ۸ باشد");
}

export function validateCategory(i: unknown): Validated<(typeof VEHICLE_CATEGORIES)[number]> {
  return typeof i === "string" && (VEHICLE_CATEGORIES as readonly string[]).includes(i) ? ok(i as (typeof VEHICLE_CATEGORIES)[number]) : fail("نوع خودرو را انتخاب کنید");
}

export function parseIntLike(i: unknown): number | null {
  if (typeof i === "number") return Number.isInteger(i) ? i : null;
  if (typeof i !== "string") return null;
  const s = toLatinDigits(i).replace(/[,٬\s]/g, "");
  return /^\d{1,9}$/.test(s) ? Number(s) : null;
}

export function validateFare(i: unknown): Validated<number> {
  const n = parseIntLike(i);
  if (n === null) return fail("هزینه‌ی هر نفر را به تومان وارد کنید");
  if (n < RIDE_POLICY.minFare || n > RIDE_POLICY.maxFare) return fail("هزینه‌ی هر نفر باید بین ۱۰٬۰۰۰ و ۵٬۰۰۰٬۰۰۰ تومان باشد");
  if (n % RIDE_POLICY.fareStep !== 0) return fail("هزینه باید مضرب ۱٬۰۰۰ تومان باشد");
  return ok(n);
}

export function validateSeats(i: unknown, vehicleCapacity: number): Validated<number> {
  const n = parseIntLike(i);
  const max = Math.min(vehicleCapacity - 1, RIDE_POLICY.maxSeatsPerRide);
  if (n === null || n < 1 || n > max) return fail(max < 1 ? "ظرفیت این خودرو برای هم‌سفر کافی نیست" : `تعداد صندلی خالی باید بین ۱ تا ${max} باشد`);
  return ok(n);
}

/** توضیحات: شماره تماس، لینک و آیدی ممنوع (حریم خصوصی D-09 و جلوگیری از اسپم/فیشینگ) */
export function validateNotes(i: unknown, max = 500, label = "توضیحات"): Validated<string | null> {
  if (i === undefined || i === null) return ok(null);
  if (typeof i !== "string") return fail(`${label} نامعتبر است`);
  // کنترل‌کاراکترها حذف، خط جدید به فاصله، سپس نرمال‌سازی
  const v = normalizePersianText(i.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ""));
  if (v === "") return ok(null);
  if (v.length > max) return fail(`متن نباید بیش از ${max} نویسه باشد`);
  const latin = toLatinDigits(v);
  // «رشته‌ی شماره‌مانند»: رقم‌ها که فقط با فاصله/خط‌تیره/نقطه/پرانتز جدا شده‌اند (حروف و «:» رشته را می‌شکنند؛
  // پس «ساعت ۸:۴۵ و ۱۵۰۰۰۰ تومان» شماره نیست ولی «0912 345 6789» و «091251456» هست)
  for (const run of latin.match(/\+?\d(?:[\s\-.()]{0,2}\d)*/g) ?? []) {
    const d = run.replace(/\D/g, "");
    if (d.length >= 9 || /^(?:98|0)?9\d{9}$/.test(d)) return fail(`درج شماره تماس در ${label} مجاز نیست`);
  }
  if (/https?:|www\.|t\.me|wa\.me|instagram|telegram|whatsapp|واتساپ|تلگرام|اینستاگرام|\.(com|ir|org|net|me|io)\b|@\w/i.test(latin)) return fail(`درج لینک یا آیدی در ${label} مجاز نیست`);
  return ok(v);
}

export interface DepartureInput {
  date: unknown; // ISO میلادی YYYY-MM-DD (خروجی JalaliDatePicker)
  time: unknown; // HH:MM
}

/** تاریخ+ساعت (وقت تهران) → لحظه‌ی UTC؛ با بررسی حداقل ۳۰ دقیقه فاصله و حداکثر ۶۰ روز */
export function validateDeparture(input: DepartureInput, now: Date): Validated<Date> {
  const d = typeof input.date === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(toLatinDigits(input.date).trim()) : null;
  const t = typeof input.time === "string" ? /^(\d{1,2}):(\d{2})$/.exec(toLatinDigits(input.time).trim()) : null;
  if (!d) return fail("تاریخ حرکت را انتخاب کنید");
  if (!t) return fail("ساعت حرکت را انتخاب کنید");
  const [y, m, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hh, mm] = [Number(t[1]), Number(t[2])];
  // اعتبار تقویمی (۳۱ فروردین‌ماه میلادی نادرست و…)
  const probe = new Date(Date.UTC(y, m - 1, day));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== day || hh > 23 || mm > 59) return fail("تاریخ یا ساعت نامعتبر است");
  const at = zonedPartsToInstant({ year: y, month: m, day, hour: hh, minute: mm }, RIDE_TZ);
  if (!at) return fail("تاریخ یا ساعت نامعتبر است");
  if (at.getTime() < now.getTime() + RIDE_POLICY.minLeadMinutes * 60_000) return fail("زمان حرکت باید حداقل ۳۰ دقیقه بعد باشد");
  if (at.getTime() > now.getTime() + RIDE_POLICY.maxLeadDays * 86_400_000) return fail("حداکثر تا ۶۰ روز آینده می‌توانید سفر ثبت کنید");
  return ok(at);
}
