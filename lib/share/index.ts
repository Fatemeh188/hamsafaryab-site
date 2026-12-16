/** ثابت‌ها و قالب پیام اشتراک سفر — بدون وابستگی سروری (کلاینت هم استفاده می‌کند) */

export const SHARE_POLICY = { maxActivePerRide: 3, createsPerDay: 20, expiresAfterDepartureHours: 24 } as const;

/** ۳۲ بایت تصادفی به‌صورت base64url ⇒ ۴۳ نویسه */
export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export const EMERGENCY_NUMBERS = [
  { number: "110", label: "پلیس" },
  { number: "115", label: "اورژانس" },
] as const;

/** متنی که کاربر برای نزدیکانش می‌فرستد (فقط مسیر و پیوند؛ شماره‌ی تماس یا پلاک کامل ندارد) */
export function shareMessage(origin: string, destination: string, url: string): string {
  return `من در یک سفر هم‌سفری از ${origin} به ${destination} هستم. جزئیات سفر را اینجا ببین: ${url}`;
}
