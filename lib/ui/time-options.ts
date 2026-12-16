import { toPersianDigits } from "../i18n/digits";

/** گزینه‌های ساعت برای فیلتر جستجو (هر ساعت یک گزینه؛ مقدار لاتین، نمایش فارسی) */
export const HOUR_OPTIONS: ReadonlyArray<{ value: string; label: string }> = Array.from({ length: 24 }, (_, h) => {
  const v = `${String(h).padStart(2, "0")}:00`;
  return { value: v, label: toPersianDigits(v) };
});
