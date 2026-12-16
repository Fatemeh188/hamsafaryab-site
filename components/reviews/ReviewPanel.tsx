"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Card, CardTitle } from "../ui/Card";
import { Button } from "../ui/Button";
import { TextAreaField } from "../ui/Field";
import { Icon } from "../ui/Icon";
import { toPersianDigits } from "../../lib/i18n/digits";
import { api, type ApiError } from "../auth/api";
import type { Reviewable } from "../../server/reviews/service";

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="row" role="radiogroup" aria-label="امتیاز">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${toPersianDigits(n)} از ۵`} className={`btn btn-sm ${value >= n ? "" : "btn-secondary"}`} onClick={() => onChange(n)}>
          <Icon name="star" />
        </button>
      ))}
    </div>
  );
}

function One({ rideId, t }: { rideId: string; t: Reviewable["targets"][number] }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api(`/api/rides/${rideId}/reviews`, { method: "POST", json: { revieweeId: t.userId, rating, comment } });
      router.refresh();
    } catch (err) {
      const a = err as ApiError;
      setFields(a.fields ?? {});
      setError(a.fields ? null : a.message);
      setBusy(false);
    }
  }

  if (t.reviewed) return <p className="muted">نظر شما درباره‌ی {t.firstName} ثبت شد. سپاس!</p>;
  return (
    <form onSubmit={submit} className="stack" noValidate>
      <strong>{t.role === "driver" ? "راننده" : "مسافر"}: {t.firstName}</strong>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Stars value={rating} onChange={setRating} />
      {fields.rating ? <p className="field-error" role="alert">{fields.rating}</p> : null}
      <TextAreaField label="نظر (اختیاری)" value={comment} onChange={(e) => setComment(e.target.value)} error={fields.comment} maxLength={500} hint="درج شماره تماس، لینک و آیدی مجاز نیست" />
      <Button type="submit" loading={busy} disabled={rating === 0}>ثبت نظر</Button>
    </form>
  );
}

export function ReviewPanel({ data }: { data: Reviewable }) {
  return (
    <Card>
      <CardTitle icon="star">نظر شما درباره‌ی این سفر</CardTitle>
      <p className="muted">تا ۱۴ روز پس از پایان سفر می‌توانید نظر بدهید. نظر شما با نام کوچکتان نمایش داده می‌شود.</p>
      <div className="stack">{data.targets.map((t) => <One key={t.userId} rideId={data.rideId} t={t} />)}</div>
    </Card>
  );
}
