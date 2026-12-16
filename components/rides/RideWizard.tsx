"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { SelectField, TextAreaField, TextField } from "../ui/Field";
import { JalaliDatePicker } from "../ui/JalaliDatePicker";
import { TimeSelect } from "../ui/TimeSelect";
import { isoDateToJalali, formatJalaliDate, formatTime } from "../../lib/calendar";
import { formatToman } from "../../lib/i18n/format";
import { toLatinDigits, toPersianDigits } from "../../lib/i18n/digits";
import { IRAN_CITIES, SCOPE_LABELS, findCity, rideScope } from "../../lib/geo/cities";
import { api, type ApiError } from "../auth/api";
import { CATEGORY_LABELS, CITY_SUGGESTIONS } from "./labels";
import type { VehicleItem } from "./VehiclesManager";
import { PageBanner } from "../layout/PageBanner";

const STEPS = ["مسیر و زمان", "خودرو و هزینه", "بازبینی و ثبت"] as const;
const FIELD_STEP: Record<string, 0 | 1> = { originLabel: 0, destLabel: 0, date: 0, time: 0, vehicleId: 1, seats: 1, fareToman: 1, pickupArea: 1, notes: 1, womenOnly: 1 };

export function RideWizard({ vehicles, placeSuggestions, gender = null }: { vehicles: VehicleItem[]; placeSuggestions: string[]; gender?: "female" | "male" | null }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [v, setV] = useState({ originLabel: "", destLabel: "", date: "", time: "", vehicleId: vehicles[0]?.id ?? "", seats: "", fareToman: "", pickupArea: "", notes: "" });
  const [economy, setEconomy] = useState(false);
  const [womenOnly, setWomenOnly] = useState(false);
  const [originCity, setOriginCity] = useState("");
  const [destCity, setDestCity] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  const vehicle = vehicles.find((x) => x.id === v.vehicleId);
  const maxSeats = vehicle ? Math.min(vehicle.seatCapacity - 1, 7) : 0;
  // اگر در متن مبدأ/مقصد نام شهر نیست، شهر انتخاب‌شده به انتهای آن اضافه می‌شود (بدون ستون جدید در پایگاه‌داده)
  const needOriginCity = v.originLabel.trim().length >= 2 && findCity(v.originLabel) === null;
  const needDestCity = v.destLabel.trim().length >= 2 && findCity(v.destLabel) === null;
  const withCity = (label: string, city: string) => (findCity(label) === null && city ? `${label.trim()}، ${city}` : label.trim());
  const eff = { ...v, originLabel: withCity(v.originLabel, originCity), destLabel: withCity(v.destLabel, destCity) };
  const places = useMemo(() => [...new Set([...placeSuggestions, ...CITY_SUGGESTIONS])], [placeSuggestions]);

  function nextStep() {
    const errs: Record<string, string> = {};
    if (step === 0) {
      if (v.originLabel.trim().length < 2) errs.originLabel = "مبدأ را وارد کنید";
      if (v.destLabel.trim().length < 2) errs.destLabel = "مقصد را وارد کنید";
      if (needOriginCity && !originCity) errs.originCity = "شهر مبدأ را انتخاب کنید";
      if (needDestCity && !destCity) errs.destCity = "شهر مقصد را انتخاب کنید";
      if (!v.date) errs.date = "تاریخ حرکت را انتخاب کنید";
      if (!v.time) errs.time = "ساعت حرکت را انتخاب کنید";
    } else if (step === 1) {
      if (!v.vehicleId) errs.vehicleId = "خودرو را انتخاب کنید";
      if (!v.seats) errs.seats = "تعداد صندلی خالی را انتخاب کنید";
      if (!v.fareToman.trim()) errs.fareToman = "هزینه‌ی هر نفر را وارد کنید";
    }
    setFields(errs);
    if (Object.keys(errs).length === 0) setStep((s) => Math.min(2, s + 1));
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api("/api/rides", { method: "POST", json: { ...eff, seats: Number(v.seats), fareToman: toLatinDigits(v.fareToman), economy, womenOnly: gender === "female" && womenOnly } });
      router.replace("/rides/mine?created=1");
      router.refresh();
    } catch (err) {
      const a = err as ApiError;
      if (a.fields) {
        setFields(a.fields);
        setStep(Math.min(...Object.keys(a.fields).map((k) => FIELD_STEP[k] ?? 0)));
      } else setError(a.message);
      setBusy(false);
    }
  }

  const j = v.date ? isoDateToJalali(v.date) : null;
  const dash = "—";

  return (
    <div className="page-wide">
      <PageBanner title="ثبت سفر" subtitle="سفر خود را ثبت کنید و هم‌سفر پیدا کنید." art="travel" />

      <div className="wizard">
        <section className="card stack" aria-label="فرم ثبت سفر">
          <ol className="wizard-steps" aria-label="مراحل">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? "step" : undefined} data-done={i < step ? "true" : undefined}>
                <span aria-hidden="true">{i < step ? <Icon name="check" /> : toPersianDigits(i + 1)}</span>
                {s}
              </li>
            ))}
          </ol>

          {error ? <Alert tone="danger">{error}</Alert> : null}
          {Object.keys(fields).length > 0 && step === 2 ? <Alert tone="danger">لطفاً خطاهای مشخص‌شده را اصلاح کنید.</Alert> : null}

          {step === 0 ? (
            <div className="form-grid">
              <TextField label="مبدأ" icon="pin" list="places" placeholder="مثلاً دانشگاه سمنان" value={v.originLabel} onChange={set("originLabel")} error={fields.originLabel} required />
              <TextField label="مقصد" icon="flag" list="places" placeholder="مثلاً میدان امام، تهران" value={v.destLabel} onChange={set("destLabel")} error={fields.destLabel} required />
              {needOriginCity ? <SelectField label="شهر مبدأ" icon="pin" value={originCity} onChange={(e) => setOriginCity(e.target.value)} error={fields.originCity} placeholder="انتخاب شهر" options={IRAN_CITIES.map((c) => ({ value: c, label: c }))} required /> : null}
              {needDestCity ? <SelectField label="شهر مقصد" icon="flag" value={destCity} onChange={(e) => setDestCity(e.target.value)} error={fields.destCity} placeholder="انتخاب شهر" options={IRAN_CITIES.map((c) => ({ value: c, label: c }))} required /> : null}
              <JalaliDatePicker label="تاریخ حرکت" name="date" minToday required error={fields.date} onChange={(d) => setV((p) => ({ ...p, date: d ?? "" }))} />
              <TimeSelect label="ساعت حرکت" step={15} value={v.time} onChange={set("time")} error={fields.time} required />
              {v.originLabel.trim().length >= 2 && v.destLabel.trim().length >= 2 ? (
                <p className="field-hint scope-hint" aria-live="polite" style={{ gridColumn: "1 / -1" }}>
                  {(() => {
                    const sc = rideScope(eff.originLabel, eff.destLabel);
                    return sc === "unknown"
                      ? "برای تشخیص نوع سفر (داخل‌شهری/بین‌شهری)، شهر را از فهرست بالا انتخاب کنید."
                      : `این سفر «${SCOPE_LABELS[sc]}» ثبت می‌شود.`;
                  })()}
                </p>
              ) : null}
              <datalist id="places">
                {places.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="form-grid">
              <SelectField
                label="خودرو"
                icon="car"
                value={v.vehicleId}
                onChange={(e) => setV((p) => ({ ...p, vehicleId: e.target.value, seats: "" }))}
                error={fields.vehicleId}
                options={vehicles.map((x) => ({ value: x.id, label: `${x.makeModel} — ${x.color}` }))}
                required
              />
              <SelectField
                label="صندلی خالی"
                icon="seat"
                value={v.seats}
                onChange={set("seats")}
                error={fields.seats}
                placeholder="تعداد صندلی خالی"
                options={Array.from({ length: maxSeats }, (_, i) => ({ value: String(i + 1), label: `${toPersianDigits(i + 1)} نفر` }))}
                required
              />
              <TextField label="هزینه‌ی هر نفر (تومان)" icon="wallet" inputMode="numeric" dir="ltr" placeholder="100000" value={v.fareToman} onChange={set("fareToman")} error={fields.fareToman} hint="بین ۱۰٬۰۰۰ تا ۵٬۰۰۰٬۰۰۰ تومان، مضرب هزار" required />
              <TextField label="محل سوار شدن (اختیاری)" icon="pin" placeholder="مثلاً درب اصلی دانشگاه" value={v.pickupArea} onChange={set("pickupArea")} error={fields.pickupArea} hint="محل دقیق را پس از تأیید مسافر در پیام اعلام کنید" />
              <div className="span-2 check-group">
                <label className="check"><input type="checkbox" checked={economy} onChange={(e) => setEconomy(e.target.checked)} /> سفر اقتصادی (قیمت مناسب‌تر برای دانشجوها)</label>
                {gender === "female" ? (
                  <label className="check"><input type="checkbox" checked={womenOnly} onChange={(e) => setWomenOnly(e.target.checked)} /> ویژه بانوان (فقط مسافر خانم)</label>
                ) : (
                  <p className="muted">برای ثبت سفر «ویژه بانوان»، در «تکمیل اطلاعات» جنسیت خود را «خانم» ثبت کنید.</p>
                )}
                {fields.womenOnly ? <Alert tone="danger">{fields.womenOnly}</Alert> : null}
              </div>
              <div className="span-2">
                <TextAreaField label="توضیحات (اختیاری)" value={v.notes} onChange={set("notes")} error={fields.notes} maxLength={500} hint="درج شماره تماس، لینک و آیدی مجاز نیست" />
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="stack">
              <Alert tone="info">اطلاعات را بازبینی کنید. پس از ثبت، مسیر و زمان قابل ویرایش نیست (برای تغییر، سفر را لغو و دوباره ثبت کنید).</Alert>
              <Summary v={eff} vehicle={vehicle} jalali={j} dash={dash} />
            </div>
          ) : null}

          <div className="row" style={{ justifyContent: "space-between" }}>
            <Button variant="secondary" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy}>
              مرحله‌ی قبل
            </Button>
            {step < 2 ? (
              <Button onClick={nextStep}>مرحله‌ی بعد</Button>
            ) : (
              <Button onClick={submit} loading={busy}>
                ثبت نهایی سفر
              </Button>
            )}
          </div>
        </section>

        <aside className="card stack" aria-label="پیش‌نمایش سفر">
          <h2 style={{ fontSize: "1.1rem" }}>
            <Icon name="eye" /> پیش‌نمایش اطلاعات سفر
          </h2>
          <Summary v={eff} vehicle={vehicle} jalali={j} dash={dash} />
        </aside>
      </div>
    </div>
  );
}

function Summary({ v, vehicle, jalali, dash }: { v: { originLabel: string; destLabel: string; time: string; seats: string; fareToman: string; pickupArea: string }; vehicle: VehicleItem | undefined; jalali: ReturnType<typeof isoDateToJalali>; dash: string }) {
  const fare = Number(toLatinDigits(v.fareToman).replace(/[,٬\s]/g, ""));
  const [hh, mm] = v.time ? v.time.split(":").map(Number) : [];
  return (
    <dl className="preview-list">
      <div><dt>مبدأ</dt><dd>{v.originLabel || dash}</dd></div>
      <div><dt>مقصد</dt><dd>{v.destLabel || dash}</dd></div>
      <div><dt>تاریخ حرکت</dt><dd>{jalali ? formatJalaliDate(jalali) : dash}</dd></div>
      <div><dt>ساعت حرکت</dt><dd>{hh !== undefined && mm !== undefined ? formatTime(hh, mm) : dash}</dd></div>
      <div><dt>خودرو</dt><dd>{vehicle ? `${vehicle.makeModel} (${CATEGORY_LABELS[vehicle.category]})` : dash}</dd></div>
      <div><dt>صندلی خالی</dt><dd>{v.seats ? `${toPersianDigits(v.seats)} نفر` : dash}</dd></div>
      <div><dt>هزینه‌ی هر نفر</dt><dd>{Number.isInteger(fare) && fare > 0 ? formatToman(fare) : dash}</dd></div>
      {v.pickupArea ? <div><dt>محل سوار شدن</dt><dd>{v.pickupArea}</dd></div> : null}
    </dl>
  );
}
