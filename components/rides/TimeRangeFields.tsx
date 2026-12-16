import { SelectField } from "../ui/Field";
import { HOUR_OPTIONS } from "../../lib/ui/time-options";

/** بازه‌ی ساعت حرکت (اختیاری): «از ساعت … تا ساعت …»؛ خالی = هر ساعت. فرم GET ساده، بدون JS هم کار می‌کند. */
export function TimeRangeFields({ from, to, error }: { from?: string; to?: string; error?: string }) {
  return (
    <div className="time-range" role="group" aria-label="بازه‌ی ساعت حرکت">
      <SelectField name="timeFrom" label="از ساعت" icon="clock" defaultValue={from ?? ""} placeholder="هر ساعت" options={HOUR_OPTIONS.map((o) => ({ ...o }))} />
      <SelectField name="timeTo" label="تا ساعت" icon="clock" defaultValue={to ?? ""} placeholder="هر ساعت" error={error} options={HOUR_OPTIONS.map((o) => ({ ...o }))} />
    </div>
  );
}
