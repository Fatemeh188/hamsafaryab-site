import { toLatinDigits, toPersianDigits } from "../i18n/digits";
import {
  JALALI_MONTHS,
  JALALI_WEEKDAYS,
  gregorianToJalali,
  isValidJalaliDate,
  jalaliToGregorian,
  jalaliWeekday,
  type JalaliDate,
} from "./jalali";
import { RIDE_TZ, instantToZonedParts, zonedPartsToInstant } from "./zone";

export interface JalaliDateTime extends JalaliDate {
  hh: number;
  mm: number;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** لحظه‌ی مطلق → تاریخ و ساعت جلالی به وقت تهران */
export function instantToJalaliLocal(instant: Date, tz: string = RIDE_TZ): JalaliDateTime {
  const p = instantToZonedParts(instant, tz);
  const j = gregorianToJalali(p.year, p.month, p.day);
  return { ...j, hh: p.hour, mm: p.minute };
}

/**
 * تاریخ و ساعت جلالی (وقت تهران) → لحظه‌ی مطلق UTC.
 * ورودی نامعتبر (مثلاً ۳۰ اسفند سال غیرکبیسه یا ساعت ۲۵) → null.
 */
export function jalaliLocalToInstant(
  jy: number,
  jm: number,
  jd: number,
  hh: number,
  mm: number,
  tz: string = RIDE_TZ,
): Date | null {
  if (!isValidJalaliDate(jy, jm, jd)) return null;
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const g = jalaliToGregorian(jy, jm, jd);
  return zonedPartsToInstant({ year: g.gy, month: g.gm, day: g.gd, hour: hh, minute: mm }, tz);
}

/**
 * رشته‌ی تاریخ جلالی («۱۴۰۵/۰۸/۲۵»، «1405-8-25»، «۱۴۰۵.۸.۲۵») را می‌خواند.
 * تاریخ نامعتبر → null (مرز ماه‌ها و سال کبیسه بررسی می‌شود).
 */
export function parseJalaliDate(input: string): JalaliDate | null {
  const s = toLatinDigits(input).trim();
  const m = /^(\d{4})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})$/.exec(s);
  if (!m) return null;
  const jy = Number(m[1]);
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  return isValidJalaliDate(jy, jm, jd) ? { jy, jm, jd } : null;
}

/** ساعت «18:30» یا «۱۸:۳۰» → {hh, mm} */
export function parseTime(input: string): { hh: number; mm: number } | null {
  const m = /^(\d{1,2})\s*:\s*(\d{2})$/.exec(toLatinDigits(input).trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  return hh <= 23 && mm <= 59 ? { hh, mm } : null;
}

export type JalaliDateStyle = "numeric" | "long" | "weekday-long";

/** نمایش تاریخ جلالی با ارقام فارسی: «۱۴۰۵/۰۸/۲۵» · «۲۵ آبان ۱۴۰۵» · «پنجشنبه ۲۵ آبان ۱۴۰۵» */
export function formatJalaliDate(d: JalaliDate, style: JalaliDateStyle = "numeric"): string {
  if (!isValidJalaliDate(d.jy, d.jm, d.jd)) throw new RangeError("تاریخ جلالی نامعتبر");
  if (style === "numeric") return toPersianDigits(`${d.jy}/${pad2(d.jm)}/${pad2(d.jd)}`);
  const base = `${toPersianDigits(d.jd)} ${JALALI_MONTHS[d.jm - 1]} ${toPersianDigits(d.jy)}`;
  if (style === "long") return base;
  return `${JALALI_WEEKDAYS[jalaliWeekday(d.jy, d.jm, d.jd)]} ${base}`;
}

/** ساعت با ارقام فارسی: «۱۸:۳۰» */
export function formatTime(hh: number, mm: number): string {
  return toPersianDigits(`${pad2(hh)}:${pad2(mm)}`);
}

/** لحظه → «۲۵ آبان ۱۴۰۵، ساعت ۱۸:۳۰» به وقت تهران */
export function formatJalaliDateTime(instant: Date, style: JalaliDateStyle = "long", tz: string = RIDE_TZ): string {
  const j = instantToJalaliLocal(instant, tz);
  return `${formatJalaliDate(j, style)}، ساعت ${formatTime(j.hh, j.mm)}`;
}

/** «امروز / فردا / دیروز» یا تاریخ کامل — بر مبنای روز تقویمی تهران */
export function formatRelativeDay(instant: Date, now: Date = new Date(), tz: string = RIDE_TZ): string {
  const a = instantToZonedParts(instant, tz);
  const b = instantToZonedParts(now, tz);
  const dayA = Date.UTC(a.year, a.month - 1, a.day) / 86_400_000;
  const dayB = Date.UTC(b.year, b.month - 1, b.day) / 86_400_000;
  const diff = dayA - dayB;
  if (diff === 0) return "امروز";
  if (diff === 1) return "فردا";
  if (diff === -1) return "دیروز";
  return formatJalaliDate(instantToJalaliLocal(instant, tz), "long");
}

/** تاریخ جلالی → رشته‌ی ISO میلادی `YYYY-MM-DD` (برای ارسال به سرور؛ مقدار ماشینی) */
export function jalaliToIsoDate(d: JalaliDate): string {
  const g = jalaliToGregorian(d.jy, d.jm, d.jd);
  return `${String(g.gy).padStart(4, "0")}-${pad2(g.gm)}-${pad2(g.gd)}`;
}

/** رشته‌ی ISO میلادی `YYYY-MM-DD` → تاریخ جلالی (نامعتبر → null) */
export function isoDateToJalali(iso: string): JalaliDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const gy = Number(m[1]);
  const gm = Number(m[2]);
  const gd = Number(m[3]);
  const probe = new Date(Date.UTC(gy, gm - 1, gd));
  if (probe.getUTCFullYear() !== gy || probe.getUTCMonth() !== gm - 1 || probe.getUTCDate() !== gd) return null;
  return gregorianToJalali(gy, gm, gd);
}

/** «امروز» به تقویم جلالی و وقت تهران */
export function todayJalali(now: Date = new Date(), tz: string = RIDE_TZ): JalaliDate {
  const j = instantToJalaliLocal(now, tz);
  return { jy: j.jy, jm: j.jm, jd: j.jd };
}
