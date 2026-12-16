"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Badge, Card, CardTitle } from "../ui/Card";
import { Button } from "../ui/Button";
import { TextField } from "../ui/Field";
import { toPersianDigits } from "../../lib/i18n/digits";
import { toLatinDigits } from "../../lib/i18n/digits";
import { formatToman } from "../../lib/i18n/format";
import { api, type ApiError } from "../auth/api";
import type { GroupView } from "../../server/groups/service";
import { GROUP_DISCLAIMER } from "./labels";

export function GroupActions({ g, loggedIn }: { g: GroupView; loggedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fare, setFare] = useState("");
  const role = g.viewer.role;
  const closed = g.status === "completed" || g.status === "cancelled";

  async function run(key: string, url: string, method: string, json?: unknown, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(key);
    setError(null);
    try {
      await api(url, { method, json: json ?? {} });
    } catch (e) {
      setError((e as ApiError).fields ? Object.values((e as ApiError).fields!).join(" ") : (e as ApiError).message);
    } finally {
      setBusy(null);
      router.refresh();
    }
  }
  const setStatus = (status: string, extra?: object, c?: string) => run(`s-${status}`, `/api/groups/${g.id}`, "PATCH", { status, ...extra }, c);

  return (
    <div className="stack">
      {error ? <Alert tone="danger">{error}</Alert> : null}

      {role === "none" && !closed ? (
        loggedIn ? (
          g.viewer.canJoin ? <Button loading={busy === "join"} onClick={() => run("join", `/api/groups/${g.id}/join`, "POST")}>درخواست پیوستن</Button> : <Alert tone="warning">در حال حاضر نمی‌توانید به این گروه بپیوندید (ظرفیت پر است یا گروه باز نیست).</Alert>
        ) : <Link href={`/auth?next=${encodeURIComponent(`/groups/${g.id}`)}`} className="btn">ورود برای پیوستن</Link>
      ) : null}

      {role === "requested" ? (
        <>
          <Badge tone="warning">درخواست شما در انتظار تأیید سازنده است</Badge>
          <Button variant="secondary" loading={busy === "leave"} onClick={() => run("leave", `/api/groups/${g.id}/leave`, "POST", {}, "درخواست پس گرفته شود؟")}>پس‌گرفتن درخواست</Button>
        </>
      ) : null}

      {role === "member" ? (
        <>
          <Link href={`/messages/g-${g.id}`} className="btn">گفتگوی گروه</Link>
          {!closed ? <Button variant="secondary" loading={busy === "leave"} onClick={() => run("leave", `/api/groups/${g.id}/leave`, "POST", {}, "از گروه خارج می‌شوید؟")}>ترک گروه</Button> : null}
        </>
      ) : null}

      {role === "creator" ? (
        <>
          <Link href={`/messages/g-${g.id}`} className="btn">گفتگوی گروه</Link>
          {g.requests && g.requests.length > 0 ? (
            <Card>
              <CardTitle icon="users">درخواست‌های عضویت</CardTitle>
              <div className="stack">
                {g.requests.map((r) => (
                  <div key={r.userId} className="list-card">
                    <span>{r.firstName}{r.university ? `، ${r.university}` : ""}</span>
                    <div className="row">
                      <Button size="sm" loading={busy === `a-${r.userId}`} onClick={() => run(`a-${r.userId}`, `/api/groups/${g.id}/members/${r.userId}/accept`, "POST")}>تأیید</Button>
                      <Button size="sm" variant="secondary" loading={busy === `r-${r.userId}`} onClick={() => run(`r-${r.userId}`, `/api/groups/${g.id}/members/${r.userId}/reject`, "POST")}>رد</Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
          {!closed ? (
            <Card>
              <CardTitle icon="settings">مدیریت گروه</CardTitle>
              <div className="stack">
                {g.status === "open" ? <Button loading={busy === "s-ready"} onClick={() => setStatus("ready")}>گروه کامل است، آماده‌ی سفارش</Button> : null}
                {g.status === "ready" ? (
                  <>
                    <Button loading={busy === "s-ordered"} onClick={() => setStatus("ordered")}>تاکسی را سفارش دادم</Button>
                    <Button variant="secondary" loading={busy === "s-open"} onClick={() => setStatus("open")}>بازگشت به حالت باز</Button>
                  </>
                ) : null}
                {g.status === "ordered" ? (
                  <>
                    <TextField label="کرایه‌ی نهایی (تومان)" inputMode="numeric" value={fare} onChange={(e) => setFare(e.target.value)} hint="بعد از پایان سفر وارد کنید؛ سهم هر نفر خودکار و مساوی نمایش داده می‌شود" />
                    <Button loading={busy === "s-completed"} onClick={() => setStatus("completed", { finalFareToman: toLatinDigits(fare).replace(/[^\d]/g, "") })}>پایان سفر و ثبت کرایه</Button>
                  </>
                ) : null}
                <Button variant="secondary" loading={busy === "s-cancelled"} onClick={() => setStatus("cancelled", undefined, "گروه لغو شود؟ به اعضا اطلاع داده می‌شود.")}>لغو گروه</Button>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      {g.shareToman !== null && g.finalFareToman !== null ? (
        <Card soft>
          <CardTitle icon="wallet">تقسیم هزینه (فقط نمایشی)</CardTitle>
          <p>کرایه‌ی نهایی {formatToman(g.finalFareToman)}، سهم هر نفر حدود <strong>{formatToman(g.shareToman)}</strong> ({toPersianDigits(g.confirmedCount)} نفر)</p>
        </Card>
      ) : null}
      <p className="muted">{GROUP_DISCLAIMER}</p>
    </div>
  );
}
