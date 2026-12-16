export const CATEGORY_LABELS = { sedan: "سواری", economy: "اقتصادی", luxury: "لوکس" } as const;
export type CategoryKey = keyof typeof CATEGORY_LABELS;

/** پیشنهاد مبدأ/مقصد (فقط کمک ورودی؛ سرور متن آزاد را اعتبارسنجی می‌کند) */
export const CITY_SUGGESTIONS = ["تهران", "کرج", "مشهد", "اصفهان", "شیراز", "تبریز", "قم", "اهواز", "رشت", "ساری", "سمنان", "شاهرود", "یزد", "کرمان", "زنجان", "قزوین", "همدان", "اراک", "ارومیه", "کرمانشاه"] as const;

export const STATUS_LABELS = { draft: "پیش‌نویس", published: "منتشرشده", completed: "پایان‌یافته", cancelled: "لغوشده" } as const;
