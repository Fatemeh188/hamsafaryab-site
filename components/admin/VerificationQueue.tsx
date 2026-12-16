"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { TextField } from "../ui/Field";
import { formatJalaliDateTime } from "../../lib/calendar";
import { toPersianDigits } from "../../lib/i18n/digits";
import { api, type ApiError } from "../auth/api";
import type { QueueItem } from "../../server/admin/service";

function Row({ q }: { q: QueueItem }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function view(id: string) {
    try {
      const d = await api<{ url: string }>(`/api/admin/documents/${id}`);
      window.open(d.url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError((e as ApiError).message);
    }
  }
  async function decide(decision: string) {
    setBusy(decision);
    setError(null);
    try {
      await api(`/api/admin/verifications/${q.submissionId}`, { method: "POST", json: { decision, reason } });
      router.refresh();
    } catch (e) {
      const a = e as ApiError;
      setError(a.fields ? Object.values(a.fields).join(" ") : a.message);
      setBusy(null);
    }
  }

  return (
    <Card>
      <strong>{q.displayName}</strong>
      <p className="muted">{q.university ?? "—"}، {q.fieldOfStudy ?? "—"} — {formatJalaliDateTime(new Date(q.submittedAt))}</p>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <div className="row">
        {q.documents.map((d, i) => <Button key={d.id} size="sm" variant="secondary" onClick={() => view(d.id)}>مشاهده‌ی تصویر {toPersianDigits(i + 1)}</Button>)}
      </div>
      <TextField label="دلیل (برای رد یا اصلاح الزامی است)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      <div className="row">
        <Button size="sm" loading={busy === "approve"} onClick={() => decide("approve")}>تأیید</Button>
        <Button size="sm" variant="secondary" loading={busy === "needs_correction"} onClick={() => decide("needs_correction")}>نیازمند اصلاح</Button>
        <Button size="sm" variant="secondary" loading={busy === "reject"} onClick={() => decide("reject")}>رد</Button>
      </div>
    </Card>
  );
}

export function VerificationQueue({ items }: { items: QueueItem[] }) {
  return <div className="stack">{items.length === 0 ? <p className="muted">مدرک در انتظاری وجود ندارد.</p> : items.map((q) => <Row key={q.submissionId} q={q} />)}</div>;
}
