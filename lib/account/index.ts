/** ثابت‌های حذف حساب و دانلود داده — بدون وابستگی سروری (کلاینت هم استفاده می‌کند) */

export const ACCOUNT_POLICY = { graceDays: 7, exportsPerDay: 3, deleteAttemptsPerHour: 10, maxExportRows: 1000 } as const;

/** عبارتی که کاربر باید برای تأیید حذف بنویسد */
export const DELETE_CONFIRM_PHRASE = "حذف حساب";

/** مقایسه‌ی تحمل‌پذیر: ی/ک عربی، نیم‌فاصله، فاصله‌ی اضافه */
export function normalizeConfirm(v: string): string {
  return v
    .normalize("NFKC")
    .replace(/\u200c/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim();
}
