"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { SelectField, TextField } from "../ui/Field";
import { api, type ApiError } from "./api";

interface Props {
  universities: Array<{ id: string; name: string }>;
  initial: { displayName: string; universityId: string; fieldOfStudy: string; gender: string };
  /** کد ملی قبلاً ثبت شده؛ خالی گذاشتن فیلد یعنی «همان قبلی» */
  nationalIdMasked: string | null;
  studentNumberMasked: string | null;
  next: string;
}

/** تکمیل پروفایل دانشجویی (نام، دانشگاه، رشته، شماره دانشجویی) */
export function OnboardingForm({ universities, initial, nationalIdMasked, studentNumberMasked, next }: Props) {
  const router = useRouter();
  const [v, setV] = useState({ ...initial, studentNumber: studentNumberMasked ?? "", nationalId: nationalIdMasked ?? "" });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api("/api/me", { method: "PATCH", json: v });
      router.replace(`/verification?next=${encodeURIComponent(next)}`);
      router.refresh();
    } catch (err) {
      const a = err as ApiError;
      setFields(a.fields ?? {});
      setError(a.fields ? null : a.message);
      setBusy(false);
    }
  }

  return (
    <div className="page-center">
      <div className="card page-card" style={{ textAlign: "start", alignItems: "stretch" }}>
        <h1 style={{ fontSize: "1.6rem", textAlign: "center" }}>تکمیل اطلاعات دانشجویی</h1>
        <p className="muted" style={{ textAlign: "center" }}>این اطلاعات فقط برای اطمینان از دانشجو بودن شماست. شماره دانشجویی هرگز به دیگران نمایش داده نمی‌شود.</p>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <form onSubmit={submit} className="stack" noValidate>
          <TextField label="نام و نام خانوادگی" icon="user" autoComplete="name" value={v.displayName} onChange={set("displayName")} error={fields.displayName} required />
          <SelectField
            label="دانشگاه"
            icon="flag"
            value={v.universityId}
            onChange={set("universityId")}
            error={fields.universityId}
            placeholder="انتخاب دانشگاه"
            options={universities.map((u) => ({ value: u.id, label: u.name }))}
            required
          />
          <TextField label="رشته‌ی تحصیلی" icon="star" value={v.fieldOfStudy} onChange={set("fieldOfStudy")} error={fields.fieldOfStudy} required />
          <TextField
            label="شماره دانشجویی"
            icon="shield"
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            value={v.studentNumber}
            onChange={set("studentNumber")}
            error={fields.studentNumber}
            hint={studentNumberMasked ? "ثبت‌شده؛ فقط اگر می‌خواهید عوض شود تغییرش دهید." : "۶ تا ۱۴ رقم"}
            required
          />
          <TextField
            label="کد ملی"
            icon="shield"
            inputMode="numeric"
            dir="ltr"
            autoComplete="off"
            value={v.nationalId}
            onChange={set("nationalId")}
            error={fields.nationalId}
            hint={nationalIdMasked ? "ثبت‌شده؛ فقط اگر می‌خواهید عوض شود تغییرش دهید." : "۱۰ رقم؛ فقط برای احراز هویت اولیه، رمزنگاری ذخیره می‌شود و هرگز نمایش داده نمی‌شود."}
            required={!nationalIdMasked}
          />
          <SelectField
            label="جنسیت"
            icon="user"
            value={v.gender}
            onChange={set("gender")}
            error={fields.gender}
            placeholder="انتخاب جنسیت"
            hint="برای سفرهای ویژه‌ی بانوان لازم است؛ در نمایه‌ی عمومی نشان داده نمی‌شود."
            options={[{ value: "female", label: "خانم" }, { value: "male", label: "آقا" }]}
            required
          />
          <Button type="submit" block loading={busy}>
            ذخیره و ادامه
          </Button>
        </form>
      </div>
    </div>
  );
}
