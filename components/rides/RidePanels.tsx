"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Badge } from "../ui/Card";
import { Button } from "../ui/Button";
import { SelectField, TextAreaField } from "../ui/Field";
import { toPersianDigits } from "../../lib/i18n/digits";
import { api, type ApiError } from "../auth/api";
import { reqLabel, reqTone } from "./request-labels";
import { SeatPicker, type SeatOption } from "./SeatPicker";
import { SEAT_LABELS } from "../../lib/rides/seats";


const CANNOT: Record<string, string> = {
  OWNER: "این سفر متعلق به خود شماست.",
  NOT_VERIFIED: "برای درخواست باید دانشجو بودن شما تأیید شده باشد.",
  FULL: "ظرفیت این سفر تکمیل است.",
  WOMEN_ONLY: "این سفر ویژه‌ی بانوان است و شما شامل آن نمی‌شوید.",
  CLOSED: "این سفر دیگر باز نیست.",
};

interface PassengerProps {
  rideId: string;
  maxSeats: number;
  seatMap?: SeatOption[];
  viewer: { saved: boolean; request: { id: string; status: string; seats: number } | null; cannotRequest: string | null };
}

/** پنل مسافر: درخواست پیوستن، انصراف، ذخیره */
export function PassengerPanel({ rideId, maxSeats, seatMap = [], viewer }: PassengerProps) {
  const router = useRouter();
  const [seats, setSeats] = useState("1");
  const [message, setMessage] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(viewer.saved);

  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await fn();
      router.refresh();
    } catch (e) {
      const a = e as ApiError;
      setFields(a.fields ?? {});
      setError(a.fields ? null : a.message);
    } finally {
      setBusy(false);
    }
  }

  const toggleSave = () =>
    run(async () => {
      await api(`/api/rides/${rideId}/save`, { method: saved ? "DELETE" : "POST", json: saved ? undefined : {} });
      setSaved(!saved);
    });

  return (
    <div className="card stack">
      {error ? <Alert tone="danger">{error}</Alert> : null}

      {viewer.cannotRequest === "GUEST" ? (
        <>
          <p>برای درخواست پیوستن، وارد حساب خود شوید.</p>
          <Link className="btn" href={`/auth?next=${encodeURIComponent(`/rides/${rideId}`)}`}>ورود یا ثبت‌نام</Link>
        </>
      ) : viewer.request ? (
        <>
          <div className="row">
            <strong>درخواست شما:</strong> <Badge tone={reqTone(viewer.request.status)}>{reqLabel(viewer.request.status)}</Badge>
            <span className="muted">{toPersianDigits(viewer.request.seats)} صندلی</span>
          </div>
          {viewer.request.status === "accepted" ? <Alert tone="success">محل دقیق سوار شدن بالا نمایش داده می‌شود. برای هماهنگی بیشتر، پیام‌رسان در فاز بعد فعال می‌شود.</Alert> : null}
          <Button variant="secondary" loading={busy} onClick={() => window.confirm("درخواست لغو شود؟") && run(() => api(`/api/requests/${viewer.request!.id}/withdraw`, { method: "POST", json: {} }))}>
            انصراف از درخواست
          </Button>
        </>
      ) : viewer.cannotRequest && viewer.cannotRequest !== "NOT_VERIFIED" ? (
        <Alert tone="info">{CANNOT[viewer.cannotRequest] ?? "امکان درخواست وجود ندارد."}</Alert>
      ) : viewer.cannotRequest === "NOT_VERIFIED" ? (
        <>
          <Alert tone="warning">{CANNOT.NOT_VERIFIED}</Alert>
          <Link className="btn" href={`/verification?next=${encodeURIComponent(`/rides/${rideId}`)}`}>تأیید دانشجو بودن</Link>
        </>
      ) : (
        <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void run(() => api(`/api/rides/${rideId}/requests`, { method: "POST", json: { seats: Number(seats), message, ...(picked.length === Number(seats) ? { seatChoices: picked } : {}) } })); }}>
          <h2 style={{ fontSize: "1.1rem" }}>درخواست پیوستن به سفر</h2>
          <SelectField label="تعداد صندلی" icon="seat" value={seats} onChange={(e) => setSeats(e.target.value)} error={fields.seats} options={Array.from({ length: Math.max(1, Math.min(4, maxSeats)) }, (_, i) => ({ value: String(i + 1), label: `${toPersianDigits(i + 1)} نفر` }))} />
          {seatMap.length > 0 ? <SeatPicker seats={seatMap} value={picked} onChange={setPicked} max={Number(seats)} /> : null}
          {picked.length > 0 && picked.length !== Number(seats) ? <p className="muted">برای ثبت صندلی، تعداد انتخاب‌ها باید با تعداد نفرها ({toPersianDigits(Number(seats))}) برابر باشد؛ وگرنه «هر صندلی» حساب می‌شود.</p> : null}
          {fields.seatChoices ? <Alert tone="danger">{fields.seatChoices}</Alert> : null}
          <TextAreaField label="پیام به راننده (اختیاری)" value={message} onChange={(e) => setMessage(e.target.value)} error={fields.message} maxLength={300} hint="درج شماره تماس و لینک مجاز نیست" />
          <Button type="submit" block loading={busy}>ارسال درخواست</Button>
        </form>
      )}

      {viewer.cannotRequest !== "OWNER" && viewer.cannotRequest !== "GUEST" ? (
        <Button variant="ghost" size="sm" onClick={toggleSave} loading={busy} aria-pressed={saved}>
          {saved ? "حذف از ذخیره‌ها" : "ذخیره‌ی سفر"}
        </Button>
      ) : null}
    </div>
  );
}

export interface DriverRequestItem {
  id: string;
  seats: number;
  status: string;
  message: string | null;
  passenger: { id: string; firstName: string; university: string | null; fieldOfStudy: string | null };
  seatChoices?: string[];
}

/** پنل راننده: فهرست درخواست‌ها، تأیید/رد */
export function DriverPanel({ requests, seatsAvailable }: { requests: DriverRequestItem[]; seatsAvailable: number }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // رد/برداشتن مسافر با «دلیل اختیاری»: فرم کوچک زیر همان درخواست باز می‌شود
  const [askId, setAskId] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  async function decide(id: string, action: "accept" | "reject", why?: string) {
    if (busyId) return;
    setBusyId(id);
    setError(null);
    try {
      await api(`/api/requests/${id}/${action}`, { method: "POST", json: why ? { reason: why } : {} });
      setAskId(null);
      setReason("");
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusyId(null);
      router.refresh();
    }
  }

  return (
    <div className="card stack">
      <h2 style={{ fontSize: "1.1rem" }}>درخواست‌های مسافران ({toPersianDigits(requests.length)})</h2>
      <p className="muted">صندلی خالی: {toPersianDigits(seatsAvailable)}</p>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {requests.length === 0 ? <p className="muted">هنوز درخواستی نرسیده است.</p> : null}
      {requests.map((r) => (
        <div key={r.id} className="req-item">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <Link href={`/students/${r.passenger.id}`}><strong>{r.passenger.firstName}</strong></Link>
            <Badge tone={reqTone(r.status)}>{reqLabel(r.status)}</Badge>
          </div>
          <span className="muted">{[r.passenger.university, r.passenger.fieldOfStudy, `${toPersianDigits(r.seats)} صندلی`, r.seatChoices && r.seatChoices.length > 0 ? `صندلی: ${r.seatChoices.map((s) => (SEAT_LABELS as Record<string, string>)[s] ?? s).join(" و ")}` : null].filter(Boolean).join("، ")}</span>
          {r.message ? <p>«{r.message}»</p> : null}
          {r.status === "pending" ? (
            <div className="row">
              <Button size="sm" loading={busyId === r.id} disabled={r.seats > seatsAvailable} onClick={() => decide(r.id, "accept")}>تأیید</Button>
              <Button size="sm" variant="secondary" disabled={busyId === r.id} onClick={() => (setAskId(r.id), setReason(""))}>رد</Button>
              {r.seats > seatsAvailable ? <span className="muted">ظرفیت کافی نیست</span> : null}
            </div>
          ) : null}
          {r.status === "accepted" ? (
            <div className="row">
              <Button size="sm" variant="secondary" disabled={busyId === r.id} onClick={() => (setAskId(r.id), setReason(""))}>برداشتن از سفر</Button>
            </div>
          ) : null}
          {askId === r.id ? (
            <div className="reason-box stack">
              <TextAreaField label="دلیل (اختیاری)" hint="خالی هم باشد مشکلی نیست. دلیل را مسافر می‌بیند؛ شماره و لینک مجاز نیست." value={reason} maxLength={120} rows={2} onChange={(e) => setReason(e.target.value)} />
              <div className="row">
                <Button size="sm" loading={busyId === r.id} onClick={() => decide(r.id, "reject", reason.trim() || undefined)}>
                  {r.status === "accepted" ? "برداشتن مسافر" : "رد درخواست"}
                </Button>
                <Button size="sm" variant="secondary" disabled={busyId === r.id} onClick={() => setAskId(null)}>انصراف</Button>
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
