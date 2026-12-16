"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { SelectField, TextAreaField, TextField } from "../ui/Field";
import { JalaliDatePicker } from "../ui/JalaliDatePicker";
import { TimeSelect } from "../ui/TimeSelect";
import { toPersianDigits } from "../../lib/i18n/digits";
import { api, type ApiError } from "../auth/api";
import { CITY_SUGGESTIONS } from "../rides/labels";
import { GROUP_DISCLAIMER } from "./labels";
import { PageBanner } from "../layout/PageBanner";

export function GroupForm({ placeSuggestions }: { placeSuggestions: string[] }) {
  const router = useRouter();
  const [v, setV] = useState({ originLabel: "", destLabel: "", date: "", time: "", targetSize: "3", notes: "" });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));
  const places = [...new Set([...placeSuggestions, ...CITY_SUGGESTIONS])];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const d = await api<{ group: { id: string } }>("/api/groups", { method: "POST", json: v });
      router.replace(`/groups/${d.group.id}`);
      router.refresh();
    } catch (err) {
      const a = err as ApiError;
      setFields(a.fields ?? {});
      setError(a.fields ? null : a.message);
      setBusy(false);
    }
  }

  return (
    <div className="page-wide" style={{ maxInlineSize: 640 }}>
      <PageBanner title="ساخت گروه تاکسی" subtitle="مبدأ و مقصد را بنویسید تا هم‌مسیرها بپیوندند." art="chat" />
      <Alert tone="info">{GROUP_DISCLAIMER}</Alert>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <form onSubmit={submit} className="card stack" noValidate>
        <TextField label="مبدأ" icon="pin" list="gplaces" value={v.originLabel} onChange={set("originLabel")} error={fields.originLabel} required />
        <TextField label="مقصد" icon="flag" list="gplaces" value={v.destLabel} onChange={set("destLabel")} error={fields.destLabel} required />
        <datalist id="gplaces">{places.map((p) => <option key={p} value={p} />)}</datalist>
        <JalaliDatePicker label="تاریخ حرکت" name="date" minToday required error={fields.departure} onChange={(d) => setV((p) => ({ ...p, date: d ?? "" }))} />
        <TimeSelect label="ساعت حرکت" step={15} value={v.time} onChange={set("time")} error={fields.departure} required />
        <SelectField label="تعداد کل نفرات (با شما)" value={v.targetSize} onChange={set("targetSize")} error={fields.targetSize} options={[2, 3, 4].map((n) => ({ value: String(n), label: `${toPersianDigits(n)} نفر` }))} />
        <TextAreaField label="توضیحات (اختیاری)" value={v.notes} onChange={set("notes")} error={fields.notes} maxLength={300} hint="درج شماره تماس، لینک و آیدی مجاز نیست" />
        <Button type="submit" loading={busy}>ساخت گروه</Button>
      </form>
    </div>
  );
}
