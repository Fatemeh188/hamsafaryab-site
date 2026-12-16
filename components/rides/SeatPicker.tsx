"use client";

import { toPersianDigits } from "../../lib/i18n/digits";

export interface SeatOption {
  id: string;
  label: string;
  taken: boolean;
}

/**
 * انتخاب صندلی (نمای بالای خودرو). اختیاری: اگر چیزی انتخاب نشود یعنی «هر صندلی».
 * دقیقاً به‌اندازه‌ی تعداد نفرها می‌شود صندلی انتخاب کرد؛ صندلی‌های تأییدشده برای دیگران غیرفعال‌اند.
 * جای صندلی‌ها (در حالت راست‌به‌چپ): ردیف جلو = راننده + «جلو»؛ ردیف عقب = «عقب چپ، وسط، راست» از چپ به راست واقعی خودرو.
 */
export function SeatPicker({ seats, value, onChange, max }: { seats: SeatOption[]; value: string[]; onChange: (v: string[]) => void; max: number }) {
  const byId = new Map(seats.map((s) => [s.id, s]));
  const toggle = (id: string) => {
    const s = byId.get(id);
    if (!s || s.taken) return;
    if (value.includes(id)) onChange(value.filter((x) => x !== id));
    else if (value.length < max) onChange([...value, id]);
    else onChange([...value.slice(1), id]); // به سقف رسید: قدیمی‌ترین انتخاب جایگزین می‌شود
  };
  const cell = (id: string, short: string) => {
    const s = byId.get(id);
    if (!s) return <span className="seat seat-off" aria-hidden="true" />;
    const on = value.includes(id);
    return (
      <button type="button" className="seat" data-on={on || undefined} data-taken={s.taken || undefined} disabled={s.taken} aria-pressed={on} aria-label={`${s.label}${s.taken ? " — اشغال" : ""}`} onClick={() => toggle(id)}>
        {short}
      </button>
    );
  };
  return (
    <fieldset className="seat-picker">
      <legend>صندلی دلخواه (اختیاری)</legend>
      <div className="seat-car" role="group" aria-label="نقشه‌ی صندلی‌های خودرو">
        <div className="seat-row">
          <span className="seat seat-driver" aria-hidden="true">راننده</span>
          {cell("front", "جلو")}
        </div>
        <div className="seat-row">
          {cell("rear_left", "عقب چپ")}
          {cell("rear_middle", "عقب وسط")}
          {cell("rear_right", "عقب راست")}
        </div>
      </div>
      <p className="muted seat-hint">
        {value.length === 0 ? "انتخاب نکنید تا هر صندلی خالی به شما برسد." : `${toPersianDigits(value.length)} صندلی انتخاب شد.`}
      </p>
    </fieldset>
  );
}
