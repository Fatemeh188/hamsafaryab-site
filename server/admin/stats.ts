import { toPersianDigits } from "../../lib/i18n/digits";
import { instantToJalaliLocal } from "../../lib/calendar";
import type { Container } from "../auth/context";
import type { StatGroup, StatSeries, UserRecord } from "../auth/ports";
import { isAdmin, type AdminResult } from "./service";

const DAY = 86_400_000;
export const STATS_POLICY = { ranges: [7, 30, 90], defaultDays: 30 } as const;

export interface DayPoint {
  /** `YYYY-MM-DD` به وقت تهران (میلادی؛ برای ترتیب و تست) */
  day: string;
  /** برچسب جلالی کوتاه `ماه/روز` */
  label: string;
  n: number;
}

export interface AdminStats {
  days: number;
  generatedAt: string;
  /** جمع هر سری در بازه */
  windowTotals: Record<StatSeries, number>;
  /** قدیمی‌ترین روز اول */
  series: Record<StatSeries, DayPoint[]>;
  breakdown: Record<StatGroup, Record<string, number>>;
  users: { total: number; active: number; suspended: number; deleted: number };
}

const SERIES: StatSeries[] = ["users", "rides", "requests", "reports"];
const GROUPS: StatGroup[] = ["users", "verification", "rides", "requests", "reports", "groups", "reviews"];

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" });
/** کلید روز تهران. ایران ساعت تابستانی ندارد ⇒ کم‌کردن ۲۴ ساعت‌ها همیشه روز قبل است */
export const tehranDayKey = (d: Date): string => dayFmt.format(d);

/** ورودی نامعتبر یا خارج از {۷، ۳۰، ۹۰} ⇒ پیش‌فرض ۳۰ */
export function parseDays(v: unknown): number {
  const n = typeof v === "string" && /^\d{1,3}$/.test(v) ? Number(v) : typeof v === "number" ? v : NaN;
  return (STATS_POLICY.ranges as readonly number[]).includes(n) ? n : STATS_POLICY.defaultDays;
}

function shortLabel(day: string): string {
  const j = instantToJalaliLocal(new Date(`${day}T12:00:00+03:30`));
  return toPersianDigits(`${j.jm}/${j.jd}`);
}

/**
 * آمار تجمیعی برای ادمین. فقط ادمین؛ ناظر/دیگران ⇒ ۴۰۴ (مثل لاگ ممیزی).
 * فقط شمارش است: هیچ شناسه، نام، شماره یا ردیف کاربری برنمی‌گردد.
 */
export async function getAdminStats(c: Container, admin: UserRecord, daysInput?: unknown): Promise<AdminResult<AdminStats>> {
  if (!isAdmin(admin)) return { ok: false, code: "NOT_FOUND" };
  const days = parseDays(daysInput);
  const now = c.now();
  // روزهای بازه، قدیمی‌ترین اول
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(tehranDayKey(new Date(now.getTime() - i * DAY)));
  const since = new Date(now.getTime() - (days + 1) * DAY); // یک روز حاشیه؛ ردیف‌های بیرون از keys نادیده گرفته می‌شوند

  const [rawSeries, rawGroups] = await Promise.all([
    Promise.all(SERIES.map(async (s) => [s, await c.store.countCreatedByDay(s, since)] as const)),
    Promise.all(GROUPS.map(async (g) => [g, await c.store.countByStatus(g)] as const)),
  ]);

  const series = {} as AdminStats["series"];
  const windowTotals = {} as AdminStats["windowTotals"];
  for (const [s, rows] of rawSeries) {
    const byDay = new Map(rows.map((r) => [r.day, r.n]));
    series[s] = keys.map((day) => ({ day, label: shortLabel(day), n: byDay.get(day) ?? 0 }));
    windowTotals[s] = series[s].reduce((a, p) => a + p.n, 0);
  }
  const breakdown = Object.fromEntries(rawGroups) as AdminStats["breakdown"];
  const u = breakdown.users;
  return {
    ok: true,
    value: {
      days,
      generatedAt: now.toISOString(),
      windowTotals,
      series,
      breakdown,
      users: { total: Object.values(u).reduce((a, b) => a + b, 0), active: u.active ?? 0, suspended: u.suspended ?? 0, deleted: u.deactivated ?? 0 },
    },
  };
}
