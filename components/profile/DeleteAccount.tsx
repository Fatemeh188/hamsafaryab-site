"use client";

import { useState } from "react";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { TextField } from "../ui/Field";
import { formatJalaliDateTime } from "../../lib/calendar";
import { toPersianDigits, toLatinDigits } from "../../lib/i18n/digits";
import { ACCOUNT_POLICY, DELETE_CONFIRM_PHRASE } from "../../lib/account";
import { api, type ApiError } from "../auth/api";

const WILL_DELETE = [
  "شماره‌ی موبایل، نام و اطلاعات دانشجویی (دانشگاه، رشته، شماره‌ی دانشجویی)",
  "تصویر کارت دانشجویی",
  "پلاک خودروهایتان",
  "یادداشت و توضیح محل سوار شدنِ سفرهایی که ثبت کرده‌اید",
  "پیام‌های گفتگوی شما، اعلان‌ها، سفرهای ذخیره‌شده و پیوندهای اشتراک سفر",
  "نشست‌های ورود شما",
];
const WILL_STAY = [
  "سفرها و درخواست‌های گذشته‌ی شما برای تاریخچه‌ی همسفرانتان؛ با نام «کاربر حذف‌شده»",
  "نظرهایی که داده یا گرفته‌اید؛ بدون نام شما (متن نظر می‌ماند، پس در آن اطلاعات شخصی ننویسید)",
  "گزارش‌هایی که ثبت کرده‌اید و سابقه‌ی اقدام‌های ناظران (برای ایمنی؛ بدون اطلاعات شخصی)",
];

/** حذف حساب با مهلت پشیمانی: کد پیامکی + نوشتن عبارت تأیید؛ حذف واقعی بعد از مهلت توسط کرون. */
export function DeleteAccount({ initialScheduledAt, canDelete }: { initialScheduledAt: string | null; canDelete: boolean }) {
  const [scheduledAt, setScheduledAt] = useState<string | null>(initialScheduledAt);
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>();

  async function sendCode() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ devCode?: string }>("/api/me/deletion/otp", { method: "POST", json: {} });
      setDevCode(r.devCode ?? null);
      setSent(true);
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!window.confirm(`حذف حساب ${toPersianDigits(ACCOUNT_POLICY.graceDays)} روز دیگر انجام می‌شود و تا آن موقع می‌توانید لغوش کنید. ادامه می‌دهید؟`)) return;
    setBusy(true);
    setError(null);
    setFieldError(undefined);
    try {
      const r = await api<{ scheduledAt: string }>("/api/me/deletion", { method: "POST", json: { code: toLatinDigits(code), confirm } });
      setScheduledAt(r.scheduledAt);
      setOpen(false);
      setSent(false);
      setCode("");
      setConfirm("");
    } catch (e) {
      const err = e as ApiError;
      setFieldError(err.fields?.confirm);
      setError(err.fields?.confirm ? null : err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/me/deletion", { method: "DELETE" });
      setScheduledAt(null);
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  if (scheduledAt) {
    return (
      <div className="stack" style={{ gap: 10 }}>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <Alert tone="warning">حذف حساب شما برای {formatJalaliDateTime(new Date(scheduledAt))} زمان‌بندی شده است. تا آن موقع می‌توانید از حساب استفاده کنید یا حذف را لغو کنید؛ پس از آن بازگشت ممکن نیست.</Alert>
        <div className="row"><Button variant="secondary" loading={busy} onClick={cancel}>لغو حذف حساب</Button></div>
      </div>
    );
  }

  if (!canDelete) return <Alert tone="info">حذف حساب برای حساب‌های ناظر و مدیر از این صفحه ممکن نیست؛ ابتدا باید نقش برداشته شود.</Alert>;

  return (
    <div className="stack" style={{ gap: 12 }}>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <div>
        <strong>پاک می‌شود</strong>
        <ul>{WILL_DELETE.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
      <div>
        <strong>ناشناس می‌ماند</strong>
        <ul>{WILL_STAY.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
      <p className="muted">
        اگر سفر یا گروه فعال دارید، ابتدا باید آن را لغو یا تمام کنید. حذف {toPersianDigits(ACCOUNT_POLICY.graceDays)} روز بعد انجام می‌شود و تا آن موقع قابل لغو است. بعد از حذف می‌توانید با همان شماره حساب تازه بسازید، ولی سابقه برنمی‌گردد.
      </p>
      {!open ? (
        <div className="row"><Button variant="danger" onClick={() => setOpen(true)}>می‌خواهم حسابم حذف شود</Button></div>
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          <div className="row">
            <Button variant="secondary" size="sm" loading={busy && !sent} onClick={sendCode}>{sent ? "ارسال دوباره‌ی کد" : "ارسال کد تأیید به شماره‌ی من"}</Button>
          </div>
          {devCode ? <Alert tone="warning">حالت آزمایشی (فقط محیط توسعه) — کد: <bdi dir="ltr">{devCode}</bdi></Alert> : null}
          {sent ? (
            <>
              <TextField label="کد تأیید پیامک‌شده" inputMode="numeric" autoComplete="one-time-code" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} />
              <TextField label={`برای تأیید بنویسید: ${DELETE_CONFIRM_PHRASE}`} value={confirm} onChange={(e) => setConfirm(e.target.value)} error={fieldError} />
              <div className="row">
                <Button variant="danger" loading={busy} disabled={code.trim().length < 6 || confirm.trim().length === 0} onClick={submit}>زمان‌بندی حذف حساب</Button>
                <Button variant="ghost" onClick={() => setOpen(false)}>انصراف</Button>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
