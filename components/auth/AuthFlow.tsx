"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { TextField } from "../ui/Field";
import { toLatinDigits, toPersianDigits } from "../../lib/i18n/digits";
import { api, type ApiError } from "./api";

type Step = "phone" | "code";

/** ورود/ثبت‌نام یکپارچه با کد یک‌بارمصرف پیامکی (بدون رمز عبور) */
export function AuthFlow({ next }: { next: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devCode, setDevCode] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ resendAfterSec: number; devCode?: string }>("/api/auth/otp/request", { method: "POST", json: { phone: toLatinDigits(phone) } });
      setDevCode(r.devCode ?? null);
      setCooldown(r.resendAfterSec);
      setCode("");
      setStep("code");
    } catch (err) {
      const a = err as ApiError;
      if (a.status === 429 && a.retryAfterSec) setCooldown(a.retryAfterSec);
      setError(a.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ needsOnboarding: boolean }>("/api/auth/otp/verify", { method: "POST", json: { phone: toLatinDigits(phone), code: toLatinDigits(code) } });
      router.replace(r.needsOnboarding ? `/onboarding?next=${encodeURIComponent(next)}` : next);
      router.refresh();
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <div className="page-center">
      <div className="card page-card" style={{ textAlign: "start", alignItems: "stretch" }}>
        <h1 style={{ fontSize: "1.6rem", textAlign: "center" }}>ورود یا ثبت‌نام</h1>
        <p className="muted" style={{ textAlign: "center" }}>
          {step === "phone" ? "شماره موبایل خود را وارد کنید تا کد تأیید برایتان پیامک شود." : `کد ۶ رقمی ارسال‌شده به ${toPersianDigits(phone)} را وارد کنید.`}
        </p>

        {error ? <Alert tone="danger">{error}</Alert> : null}

        {step === "phone" ? (
          <form onSubmit={sendCode} className="stack" noValidate>
            <TextField label="شماره موبایل" icon="user" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="09123456789" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            <Button type="submit" block loading={busy} disabled={phone.trim().length < 10 || cooldown > 0}>
              {cooldown > 0 ? `ارسال دوباره تا ${toPersianDigits(cooldown)} ثانیه` : "دریافت کد تأیید"}
            </Button>
          </form>
        ) : (
          <form onSubmit={verify} className="stack" noValidate>
            {devCode ? <Alert tone="warning">حالت آزمایشی (فقط محیط توسعه) — کد: <bdi dir="ltr">{devCode}</bdi></Alert> : null}
            <TextField
              autoFocus
              label="کد تأیید"
              icon="shield"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={12}
              placeholder="------"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <Button type="submit" block loading={busy} disabled={toLatinDigits(code).replace(/\s/g, "").length !== 6}>
              ورود
            </Button>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <Button variant="ghost" size="sm" onClick={() => { setStep("phone"); setError(null); }}>
                ویرایش شماره
              </Button>
              <Button variant="ghost" size="sm" disabled={cooldown > 0 || busy} onClick={() => sendCode()}>
                {cooldown > 0 ? `ارسال دوباره (${toPersianDigits(cooldown)})` : "ارسال دوباره کد"}
              </Button>
            </div>
          </form>
        )}
        <p className="muted" style={{ fontSize: ".85rem", textAlign: "center" }}>
          ورود به معنای پذیرش قوانین استفاده از همسفریاب است.
        </p>
      </div>
    </div>
  );
}
