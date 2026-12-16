"use client";

import { useState } from "react";
import { Alert, Card, CardTitle } from "../ui/Card";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toPersianDigits } from "../../lib/i18n/digits";
import { SHARE_POLICY, shareMessage } from "../../lib/share";
import { api, type ApiError } from "../auth/api";

/**
 * اشتراک سفر با نزدیکان. لینک فقط همان لحظه‌ی ساخت دیده می‌شود (سرور فقط هش را نگه می‌دارد).
 * هر کسی لینک را داشته باشد مسیر/زمان/مشخصات خودرو را می‌بیند؛ شماره و نام کامل نه.
 */
export function SharePanel({ rideId, initialActive, origin, dest }: { rideId: string; initialActive: number; origin: string; dest: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [active, setActive] = useState(initialActive);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function create() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const r = await api<{ path: string; active: number }>(`/api/rides/${rideId}/shares`, { method: "POST" });
      setUrl(`${window.location.origin}${r.path}`);
      setActive(r.active);
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (busy || !window.confirm("اشتراک متوقف شود؟ لینک‌هایی که فرستاده‌اید دیگر کار نمی‌کنند.")) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await api(`/api/rides/${rideId}/shares`, { method: "DELETE" });
      setUrl(null);
      setActive(0);
      setNote("اشتراک متوقف شد.");
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setNote("پیوند کپی شد.");
    } catch {
      setNote("کپی خودکار ممکن نشد؛ پیوند را از کادر بالا انتخاب و کپی کنید.");
    }
  }

  async function send() {
    if (!url) return;
    const text = shareMessage(origin, dest, url);
    try {
      if (typeof navigator.share === "function") await navigator.share({ text });
      else await copy();
    } catch {
      /* کاربر برگه‌ی اشتراک را بست */
    }
  }

  return (
    <Card id="share" className="stack" style={{ gap: 10 }}>
      <CardTitle icon="users">اشتراک سفر با نزدیکان</CardTitle>
      <p className="muted">
        پیوندی بسازید و برای خانواده یا دوستان بفرستید تا مسیر، زمان و مشخصات خودرو را ببینند. شماره‌ی تماس و نام کامل شما در آن نیست. پیوند تا {toPersianDigits(SHARE_POLICY.expiresAfterDepartureHours)} ساعت پس از زمان حرکت معتبر است و هر زمان می‌توانید آن را ببندید.
      </p>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {note ? <Alert tone="success">{note}</Alert> : null}
      {url ? (
        <div className="stack" style={{ gap: 8 }}>
          <div className="control">
            <input readOnly value={url} dir="ltr" aria-label="پیوند اشتراک" onFocus={(e) => e.currentTarget.select()} />
          </div>
          <div className="row">
            <Button size="sm" onClick={send}><Icon name="send" />ارسال برای نزدیکان</Button>
            <Button size="sm" variant="secondary" onClick={copy}>کپی پیوند</Button>
            <a className="btn btn-sm btn-secondary" href={`sms:?&body=${encodeURIComponent(shareMessage(origin, dest, url))}`}>پیامک</a>
          </div>
          <p className="muted" style={{ fontSize: "0.85rem" }}>این پیوند فقط همین حالا نمایش داده می‌شود؛ اگر گم شد، پیوند تازه بسازید.</p>
        </div>
      ) : null}
      <div className="row">
        <Button size="sm" variant={url ? "secondary" : "primary"} onClick={create} loading={busy}>
          {url ? "ساخت پیوند تازه" : "ساخت پیوند اشتراک"}
        </Button>
        {active > 0 ? <Button size="sm" variant="ghost" onClick={revoke} disabled={busy}>توقف اشتراک ({toPersianDigits(active)} پیوند فعال)</Button> : null}
      </div>
    </Card>
  );
}
