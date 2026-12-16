"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Badge, Card } from "../ui/Card";
import { Button } from "../ui/Button";
import { TextField } from "../ui/Field";
import { formatJalaliDateTime } from "../../lib/calendar";
import { api, type ApiError } from "../auth/api";
import type { ReportView } from "../../server/admin/service";

const ST: Record<string, string> = { open: "باز", in_review: "در بررسی", resolved: "رسیدگی‌شده", dismissed: "ردشده" };

function Row({ r, isAdmin }: { r: ReportView; isAdmin: boolean }) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [days, setDays] = useState("3");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const closed = r.status === "resolved" || r.status === "dismissed";

  async function run(key: string, url: string, method: string, json: unknown, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(key);
    setError(null);
    try {
      await api(url, { method, json });
      router.refresh();
    } catch (e) {
      const a = e as ApiError;
      setError(a.fields ? Object.values(a.fields).join(" ") : a.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <div className="list-card">
        <strong>{r.categoryLabel}</strong>
        <Badge tone={closed ? "neutral" : "warning"}>{ST[r.status] ?? r.status}</Badge>
      </div>
      <p>{r.target.summary}</p>
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{r.description}</p>
      <p className="muted">گزارش‌دهنده: {r.reporterFirstName}، {formatJalaliDateTime(new Date(r.createdAt))}</p>
      {r.moderatorNotes ? <p className="muted">یادداشت: {r.moderatorNotes}</p> : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {!closed ? (
        <div className="stack">
          <TextField label="یادداشت رسیدگی" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          <div className="row">
            {r.status === "open" ? <Button size="sm" variant="secondary" loading={busy === "rv"} onClick={() => run("rv", `/api/admin/reports/${r.id}`, "PATCH", { status: "in_review" })}>در حال بررسی</Button> : null}
            <Button size="sm" loading={busy === "rs"} onClick={() => run("rs", `/api/admin/reports/${r.id}`, "PATCH", { status: "resolved", notes })}>رسیدگی شد</Button>
            <Button size="sm" variant="secondary" loading={busy === "ds"} onClick={() => run("ds", `/api/admin/reports/${r.id}`, "PATCH", { status: "dismissed", notes })}>رد گزارش</Button>
          </div>
          {r.target.type === "review" ? (
            <Button size="sm" variant="secondary" loading={busy === "hide"} onClick={() => run("hide", `/api/admin/reviews/${r.target.id}`, "PATCH", { status: "hidden", reason: notes }, "این نظر پنهان شود؟")}>پنهان‌کردن نظر</Button>
          ) : null}
          {r.target.subjectUserId ? (
            <div className="row">
              <div style={{ inlineSize: 120 }}><TextField label={isAdmin ? "روز (۰ = دائمی)" : "روز (تا ۷)"} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></div>
              <Button size="sm" variant="secondary" loading={busy === "sp"} onClick={() => run("sp", `/api/admin/users/${r.target.subjectUserId}/suspend`, "POST", { days: Number(days), reason: notes }, "حساب مربوطه تعلیق شود؟ از همه‌ی دستگاه‌ها خارج می‌شود.")}>تعلیق صاحب مورد</Button>
              {isAdmin ? <Button size="sm" variant="ghost" loading={busy === "ri"} onClick={() => run("ri", `/api/admin/users/${r.target.subjectUserId}/reinstate`, "POST", { reason: notes })}>رفع تعلیق</Button> : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

export function ReportsQueue({ items, isAdmin }: { items: ReportView[]; isAdmin: boolean }) {
  return (
    <div className="stack">
      {items.length === 0 ? <p className="muted">گزارش بازی وجود ندارد.</p> : items.map((r) => <Row key={r.id} r={r} isAdmin={isAdmin} />)}
    </div>
  );
}
