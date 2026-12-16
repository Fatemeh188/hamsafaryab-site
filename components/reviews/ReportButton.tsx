"use client";

import { useState } from "react";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { SelectField, TextAreaField } from "../ui/Field";
import { Icon } from "../ui/Icon";
import { api, type ApiError } from "../auth/api";
import { REPORT_CATEGORIES } from "../../lib/report-categories";

export function ReportButton({ targetType, targetId, loggedIn }: { targetType: "ride" | "group" | "user" | "review"; targetId: string; loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!loggedIn) return null;
  if (done) return <Alert tone="success">گزارش شما ثبت شد و بررسی می‌شود.</Alert>;
  if (!open) return <Button variant="ghost" size="sm" onClick={() => setOpen(true)}><Icon name="alert" />گزارش تخلف</Button>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api("/api/reports", { method: "POST", json: { targetType, targetId, category, description } });
      setDone(true);
    } catch (err) {
      const a = err as ApiError;
      setFields(a.fields ?? {});
      setError(a.fields ? null : a.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card stack" noValidate>
      <strong>گزارش تخلف</strong>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <SelectField label="دسته‌بندی" value={category} onChange={(e) => setCategory(e.target.value)} error={fields.category} placeholder="انتخاب کنید" options={Object.entries(REPORT_CATEGORIES).map(([value, label]) => ({ value, label }))} required />
      <TextAreaField label="توضیح" value={description} onChange={(e) => setDescription(e.target.value)} error={fields.description} maxLength={1000} hint="چه اتفاقی افتاد؟ (حداقل ۱۰ نویسه)" required />
      <div className="row">
        <Button type="submit" loading={busy}>ارسال گزارش</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>انصراف</Button>
      </div>
      <p className="muted">در موارد خطر فوری با پلیس ۱۱۰ تماس بگیرید؛ این گزارش فوری بررسی نمی‌شود.</p>
    </form>
  );
}
