/** منطق خالص آواتار (بدون React)؛ رنگ فقط از «بذر» (نام) تعیین می‌شود تا برای هر کاربر ثابت بماند. */
export const AVATAR_TONES = 8;

export function avatarTone(seed: string): number {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % AVATAR_TONES;
}

export function avatarInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first && /\S/.test(first) ? first : "؟";
}
