"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Badge } from "../ui/Card";
import { Button } from "../ui/Button";
import { formatJalaliDateTime } from "../../lib/calendar";
import { formatToman } from "../../lib/i18n/format";
import { toPersianDigits } from "../../lib/i18n/digits";
import { api, type ApiError } from "../auth/api";
import { reqLabel, reqTone } from "./request-labels";
import { PageBanner } from "../layout/PageBanner";
import { EmptyState } from "../ui/EmptyState";

export interface MyRequestRow {
  id: string;
  rideId: string;
  seats: number;
  status: string;
  ride: { originLabel: string; destLabel: string; departureAt: string; fareToman: number } | null;
}

export function MyRequests({ items }: { items: MyRequestRow[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function withdraw(id: string) {
    if (!window.confirm("درخواست لغو شود؟")) return;
    setBusy(id);
    setError(null);
    try {
      await api(`/api/requests/${id}/withdraw`, { method: "POST", json: {} });
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(null);
      router.refresh();
    }
  }

  return (
    <div className="page-wide">
      <PageBanner title="درخواست‌های من" subtitle="وضعیت درخواست‌هایی که برای سفرها فرستاده‌اید." art="request" />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {items.length === 0 ? <EmptyState art="request" title="هنوز درخواستی نداده‌اید"><Link href="/search" className="btn">جستجوی سفر</Link></EmptyState> : null}
      <div className="stack">
        {items.map((r) => (
          <article key={r.id} className="card list-card">
            <div className="stack" style={{ gap: 4 }}>
              {r.ride ? (
                <>
                  <Link href={`/rides/${r.rideId}`} className="route-line">{r.ride.originLabel} <span aria-hidden="true">←</span> {r.ride.destLabel}</Link>
                  <span className="muted">{formatJalaliDateTime(new Date(r.ride.departureAt))}</span>
                  <span className="muted">{formatToman(r.ride.fareToman)}، {toPersianDigits(r.seats)} صندلی</span>
                </>
              ) : null}
            </div>
            <div className="row">
              <Badge tone={reqTone(r.status)}>{reqLabel(r.status)}</Badge>
              {r.status === "pending" || r.status === "accepted" ? (
                <Button variant="ghost" size="sm" loading={busy === r.id} onClick={() => withdraw(r.id)}>انصراف</Button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
