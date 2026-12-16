import { randomBytes } from "node:crypto";

/** UUID نسخه ۷ (مرتب‌شونده بر اساس زمان) — تصمیم D-08 */
export function uuidv7(now: number = Date.now()): string {
  const b = randomBytes(16);
  // ۴۸ بیت زمان (میلی‌ثانیه)
  b[0] = Math.floor(now / 2 ** 40) & 0xff;
  b[1] = Math.floor(now / 2 ** 32) & 0xff;
  b[2] = Math.floor(now / 2 ** 24) & 0xff;
  b[3] = Math.floor(now / 2 ** 16) & 0xff;
  b[4] = Math.floor(now / 2 ** 8) & 0xff;
  b[5] = now & 0xff;
  b[6] = ((b[6] as number) & 0x0f) | 0x70; // نسخه ۷
  b[8] = ((b[8] as number) & 0x3f) | 0x80; // نوع RFC 4122
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
