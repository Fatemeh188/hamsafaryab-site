import { formatTime } from "../../lib/calendar";
import { SelectField, type SelectFieldProps } from "./Field";

/** فهرست ساعت‌ها با گام مشخص (مقدار «HH:MM» لاتین؛ برچسب با ارقام فارسی) */
export function timeOptions(stepMinutes = 15): { value: string; label: string }[] {
  if (!Number.isInteger(stepMinutes) || stepMinutes < 1 || 1440 % stepMinutes !== 0) {
    throw new RangeError("گام باید مقسوم‌علیه ۱۴۴۰ باشد");
  }
  const out: { value: string; label: string }[] = [];
  for (let m = 0; m < 1440; m += stepMinutes) {
    const hh = Math.floor(m / 60);
    const mm = m % 60;
    out.push({ value: `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, label: formatTime(hh, mm) });
  }
  return out;
}

export type TimeSelectProps = Omit<SelectFieldProps, "options" | "icon"> & { step?: number };

export function TimeSelect({ step = 15, placeholder = "انتخاب ساعت", ...rest }: TimeSelectProps) {
  return <SelectField icon="clock" placeholder={placeholder} options={timeOptions(step)} {...rest} />;
}
