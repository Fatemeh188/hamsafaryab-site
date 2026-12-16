"use client";

import { Button } from "../ui/Button";
import { toPersianDigits } from "../../lib/i18n/digits";
import { SelectField, TextField } from "../ui/Field";
import { JalaliDatePicker } from "../ui/JalaliDatePicker";
import { TimeRangeFields } from "./TimeRangeFields";
import { CATEGORY_LABELS, type CategoryKey } from "./labels";

export interface SearchValues {
  origin: string;
  destination: string;
  date: string;
  seats: string;
  maxFare: string;
  category: string;
  sort: string;
  scope?: string;
  timeFrom?: string;
  timeTo?: string;
  women?: boolean;
  economy?: boolean;
}

/** فرم GET ساده؛ بدون JS هم کار می‌کند (اشتراک‌پذیر و قابل بوکمارک) */
export function SearchFilters({ values, errors }: { values: SearchValues; errors: Record<string, string> }) {
  return (
    <form method="get" action="/search" className="card stack" aria-label="فیلتر جستجو">
      {values.scope ? <input type="hidden" name="scope" value={values.scope} /> : null}
      <TextField name="origin" label="مبدأ" icon="pin" defaultValue={values.origin} error={errors.origin} />
      <TextField name="destination" label="مقصد" icon="flag" defaultValue={values.destination} error={errors.destination} />
      <JalaliDatePicker label="تاریخ" name="date" defaultValue={values.date || undefined} minToday error={errors.date} />
      <TimeRangeFields from={values.timeFrom} to={values.timeTo} error={errors.timeTo ?? errors.timeFrom} />
      <SelectField
        name="seats"
        label="حداقل صندلی خالی"
        icon="seat"
        defaultValue={values.seats}
        error={errors.seats}
        options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: `${toPersianDigits(n)} نفر` }))}
      />
      <TextField name="maxFare" label="سقف قیمت (تومان)" icon="wallet" inputMode="numeric" dir="ltr" defaultValue={values.maxFare} error={errors.maxFare} />
      <SelectField
        name="category"
        label="نوع خودرو"
        defaultValue={values.category}
        error={errors.category}
        placeholder="همه"
        options={(Object.keys(CATEGORY_LABELS) as CategoryKey[]).map((k) => ({ value: k, label: CATEGORY_LABELS[k] }))}
      />
      <SelectField
        name="sort"
        label="مرتب‌سازی"
        defaultValue={values.sort}
        error={errors.sort}
        options={[
          { value: "soonest", label: "زودترین حرکت" },
          { value: "cheapest", label: "ارزان‌ترین" },
          { value: "priciest", label: "گران‌ترین" },
        ]}
      />
      <fieldset className="check-group">
        <legend>فقط نمایش</legend>
        <label className="check"><input type="checkbox" name="women" value="1" defaultChecked={values.women} /> ویژه بانوان</label>
        <label className="check"><input type="checkbox" name="economy" value="1" defaultChecked={values.economy} /> سفرهای اقتصادی</label>
      </fieldset>
      <Button type="submit" block>
        جستجو
      </Button>
    </form>
  );
}
