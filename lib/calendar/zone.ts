/**
 * زمان محلی سفر (Asia/Tehran) ↔ لحظه‌ی مطلق (UTC).
 * ذخیره‌سازی: همیشه Instant (UTC). نمایش/ورودی: زمان تهران + تقویم جلالی.
 * ایران از ۱۴۰۱ ساعت تابستانی ندارد (UTC+03:30)، اما برای تاریخ‌های قدیمی‌تر از دادهٔ IANA استفاده می‌شود.
 */

export const RIDE_TZ = "Asia/Tehran";

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(tz: string): Intl.DateTimeFormat {
  let f = formatterCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US-u-ca-gregory-nu-latn", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatterCache.set(tz, f);
  }
  return f;
}

/** اجزای تقویم میلادی «محلی» برای یک لحظه در منطقه‌ی زمانی داده‌شده */
export function instantToZonedParts(instant: Date, tz: string = RIDE_TZ): ZonedParts {
  if (Number.isNaN(instant.getTime())) throw new RangeError("تاریخ نامعتبر");
  const out: Record<string, number> = {};
  for (const p of getFormatter(tz).formatToParts(instant)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year as number,
    month: out.month as number,
    day: out.day as number,
    hour: (out.hour as number) % 24,
    minute: out.minute as number,
    second: out.second as number,
  };
}

/** اختلاف منطقه زمانی با UTC به میلی‌ثانیه در یک لحظه */
function offsetMs(ms: number, tz: string): number {
  const p = instantToZonedParts(new Date(ms), tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/**
 * زمان محلی (میلادی) در منطقه‌ی زمانی → لحظه‌ی UTC.
 * اگر آن زمان محلی وجود نداشته باشد (شکاف ساعت تابستانی) → null.
 */
export function zonedPartsToInstant(
  parts: Omit<ZonedParts, "second"> & { second?: number },
  tz: string = RIDE_TZ,
): Date | null {
  const second = parts.second ?? 0;
  const guess = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, second);
  let t = guess - offsetMs(guess, tz);
  t = guess - offsetMs(t, tz);
  const back = instantToZonedParts(new Date(t), tz);
  const ok =
    back.year === parts.year &&
    back.month === parts.month &&
    back.day === parts.day &&
    back.hour === parts.hour &&
    back.minute === parts.minute;
  return ok ? new Date(t) : null;
}
