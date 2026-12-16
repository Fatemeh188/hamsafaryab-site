"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  JALALI_MONTHS,
  formatJalaliDate,
  isoDateToJalali,
  jalaliMonthLength,
  jalaliMonthStartWeekday,
  jalaliToIsoDate,
  todayJalali,
  type JalaliDate,
} from "../../lib/calendar";
import { toPersianDigits } from "../../lib/i18n";
import { FieldShell } from "./Field";
import { Icon } from "./Icon";

const DOW_SHORT = ["ش", "ی", "د", "س", "چ", "پ", "ج"] as const;
const DOW_FULL = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"] as const;

const cmp = (a: JalaliDate, b: JalaliDate): number => a.jy - b.jy || a.jm - b.jm || a.jd - b.jd;

export interface JalaliDatePickerProps {
  label: string;
  /** نام فیلد فرم؛ مقدار ارسالی ISO میلادی (YYYY-MM-DD) است، نه رشته‌ی جلالی */
  name: string;
  /** مقدار اولیه (ISO میلادی) */
  defaultValue?: string;
  /** کمترین تاریخ قابل‌انتخاب (ISO میلادی)؛ معمولاً «امروز» */
  min?: string;
  /** کمترین تاریخ = «امروز» (وقت تهران)، روی کلاینت محاسبه می‌شود تا صفحه‌های ایستا کهنه نشوند */
  minToday?: boolean;
  required?: boolean;
  error?: string;
  hint?: string;
  placeholder?: string;
  onChange?: (isoDate: string | null) => void;
}

export function JalaliDatePicker({
  label,
  name,
  defaultValue,
  min,
  minToday,
  required,
  error,
  hint,
  placeholder = "انتخاب تاریخ",
  onChange,
}: JalaliDatePickerProps) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const initial = useMemo(() => (defaultValue ? isoDateToJalali(defaultValue) : null), [defaultValue]);
  const [today, setToday] = useState<JalaliDate | null>(null);
  const minDate = useMemo(() => (min ? isoDateToJalali(min) : minToday ? today : null), [min, minToday, today]);

  const [selected, setSelected] = useState<JalaliDate | null>(initial);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<{ jy: number; jm: number }>(() => {
    const base = initial ?? minDate;
    return base ? { jy: base.jy, jm: base.jm } : { jy: 1405, jm: 1 };
  });

  // «امروز» فقط سمت کلاینت محاسبه می‌شود تا با SSR ناسازگاری ایجاد نشود
  useEffect(() => {
    const t = todayJalali();
    let alive = true;
    queueMicrotask(() => {
      if (!alive) return;
      setToday(t);
      if (!initial && !min) setView({ jy: t.jy, jm: t.jm });
    });
    return () => {
      alive = false;
    };
  }, [initial, min]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const len = jalaliMonthLength(view.jy, view.jm);
  const lead = jalaliMonthStartWeekday(view.jy, view.jm);

  const move = (delta: number) => {
    setView((v) => {
      const idx = v.jy * 12 + (v.jm - 1) + delta;
      return { jy: Math.floor(idx / 12), jm: (idx % 12) + 1 };
    });
  };
  const prevDisabled = minDate ? view.jy * 12 + view.jm <= minDate.jy * 12 + minDate.jm : false;

  const pick = (jd: number) => {
    const d = { jy: view.jy, jm: view.jm, jd };
    setSelected(d);
    setOpen(false);
    onChange?.(jalaliToIsoDate(d));
  };

  const descId = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <FieldShell label={label} hint={hint} error={error} required={required} id={`${id}-btn`}>
      <div className="dp" ref={rootRef}>
        <input type="hidden" name={name} value={selected ? jalaliToIsoDate(selected) : ""} />
        <div className="control" data-invalid={error ? "true" : undefined}>
          <span className="control-adornment">
            <Icon name="calendar" />
          </span>
          <button
            type="button"
            id={`${id}-btn`}
            className="control-button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={`${id}-pop`}
            aria-describedby={descId}
            aria-required={required || undefined}
            aria-invalid={error ? true : undefined}
            onClick={() => setOpen((o) => !o)}
          >
            <span className={selected ? undefined : "placeholder"}>
              {selected ? formatJalaliDate(selected, "weekday-long") : placeholder}
            </span>
            <Icon name="chevron-down" />
          </button>
        </div>

        {open ? (
          <div className="dp-pop" id={`${id}-pop`} role="dialog" aria-label="تقویم جلالی">
            <div className="dp-head">
              <button type="button" className="dp-nav" onClick={() => move(-1)} disabled={prevDisabled} aria-label="ماه قبل">
                <Icon name="chevron-forward" />
              </button>
              <div className="dp-title" aria-live="polite">
                {JALALI_MONTHS[view.jm - 1]} {toPersianDigits(view.jy)}
              </div>
              <button type="button" className="dp-nav" onClick={() => move(1)} aria-label="ماه بعد">
                <Icon name="chevron-back" />
              </button>
            </div>
            <div className="dp-grid" role="grid">
              {DOW_SHORT.map((d, i) => (
                <div key={d} className="dp-dow" role="columnheader" aria-label={DOW_FULL[i]}>
                  {d}
                </div>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <div key={`b${i}`} aria-hidden="true" />
              ))}
              {Array.from({ length: len }, (_, i) => {
                const jd = i + 1;
                const date = { jy: view.jy, jm: view.jm, jd };
                const disabled = minDate ? cmp(date, minDate) < 0 : false;
                const isSel = selected ? cmp(date, selected) === 0 : false;
                const isToday = today ? cmp(date, today) === 0 : false;
                return (
                  <button
                    key={jd}
                    type="button"
                    className="dp-day"
                    disabled={disabled}
                    aria-pressed={isSel}
                    data-today={isToday ? "true" : undefined}
                    aria-label={formatJalaliDate(date, "weekday-long")}
                    onClick={() => pick(jd)}
                  >
                    {toPersianDigits(jd)}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </FieldShell>
  );
}
