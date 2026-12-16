/**
 * چیدمان صندلی مسافر (نمای بالای خودرو؛ منطق خالص).
 * صندلی‌های مسافر: جلو (کنار راننده) و سه صندلی عقب. تعداد صندلی‌های «خالی» سفر از ابتدای این فهرست حساب می‌شود
 * (راننده‌ای که ۲ صندلی خالی دارد، «جلو» و «عقب راست» را عرضه می‌کند).
 */
export const SEAT_IDS = ["front", "rear_right", "rear_left", "rear_middle"] as const;
export type SeatId = (typeof SEAT_IDS)[number];

export const SEAT_LABELS: Record<SeatId, string> = {
  front: "جلو (کنار راننده)",
  rear_right: "عقب راست",
  rear_left: "عقب چپ",
  rear_middle: "عقب وسط",
};

const isSeatId = (v: string): v is SeatId => (SEAT_IDS as readonly string[]).includes(v);

/** صندلی‌هایی که این سفر عرضه می‌کند (ظرفیت کل سفر، نه فقط خالی‌ها) */
export function offeredSeats(seatsTotal: number): SeatId[] {
  // هر چهار صندلی مسافر همیشه قابل انتخاب است؛ سقف تعداد را «تعداد صندلی خالی» سفر کنترل می‌کند
  return seatsTotal >= 1 ? [...SEAT_IDS] : [];
}

export type ParsedSeats = { ok: true; seats: SeatId[] } | { ok: false };

/** ورودی (آرایه) → فهرست یکتا و معتبر؛ خالی/نبودن ⇒ «هر صندلی» (آرایه‌ی خالی) */
export function parseSeatChoices(input: unknown, count: number, seatsTotal: number): ParsedSeats {
  if (input === undefined || input === null) return { ok: true, seats: [] };
  if (!Array.isArray(input)) return { ok: false };
  if (input.length === 0) return { ok: true, seats: [] };
  if (input.length !== count) return { ok: false };
  const offered = new Set<string>(offeredSeats(seatsTotal));
  const seen = new Set<string>();
  for (const v of input) {
    if (typeof v !== "string" || !isSeatId(v) || !offered.has(v) || seen.has(v)) return { ok: false };
    seen.add(v);
  }
  return { ok: true, seats: [...seen] as SeatId[] };
}

export const joinSeats = (s: readonly string[]): string | null => (s.length > 0 ? s.join(",") : null);
export const splitSeats = (s: string | null | undefined): SeatId[] => (s ? s.split(",").filter(isSeatId) : []);
