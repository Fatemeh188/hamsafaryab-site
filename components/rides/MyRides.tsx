"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Alert, Badge } from "../ui/Card";
import { Button, LinkButton } from "../ui/Button";
import { formatJalaliDateTime } from "../../lib/calendar";
import { formatToman } from "../../lib/i18n/format";
import { toPersianDigits } from "../../lib/i18n/digits";
import { api, type ApiError } from "../auth/api";
import { STATUS_LABELS } from "./labels";
import { PageBanner } from "../layout/PageBanner";
import { EmptyState } from "../ui/EmptyState";

export interface MyRideItem {
  id: string;
  status: keyof typeof STATUS_LABELS;
  originLabel: string;
  destLabel: string;
  departureAt: string;
  seatsTotal: number;
  seatsAvailable: number;
  fareToman: number;
  vehicle: { makeModel: string; color: string } | null;
}

const TONE = { draft: "neutral", published: "success", completed: "info", cancelled: "danger" } as const;

export function MyRides({ rides, created, nowIso }: { rides: MyRideItem[]; created: boolean; nowIso: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const now = new Date(nowIso).getTime();

  async function act(id: string, action: "cancel" | "complete") {
    if (action === "cancel" && !window.confirm("این سفر لغو شود؟")) return;
    setBusyId(id);
    setError(null);
    try {
      await api(`/api/rides/${id}/${action}`, { method: "POST", json: {} });
      router.refresh();
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="page-wide">
      <PageBanner title="سفرهای من" subtitle="سفرهایی که ثبت کرده‌اید و درخواست‌هایشان." art="travel">
        <LinkButton href="/requests" variant="secondary">درخواست‌های من</LinkButton>
        <LinkButton href="/vehicles" variant="secondary">خودروهای من</LinkButton>
        <LinkButton href="/rides/new">ثبت سفر جدید</LinkButton>
      </PageBanner>
      {created ? <Alert tone="success">سفر شما ثبت شد.</Alert> : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {rides.length === 0 ? <EmptyState art="travel" title="هنوز سفری ثبت نکرده‌اید" text="اولین سفر خود را ثبت کنید تا هم‌مسیرها درخواست بدهند."><LinkButton href="/rides/new">ثبت سفر جدید</LinkButton></EmptyState> : null}
      <div className="stack">
        {rides.map((r) => {
          const started = new Date(r.departureAt).getTime() <= now;
          return (
            <article key={r.id} className="card list-card">
              <div className="stack" style={{ gap: 4 }}>
                <Link href={`/rides/${r.id}`} className="route-line">
                  {r.originLabel} <span aria-hidden="true">←</span> {r.destLabel}
                </Link>
                <div className="muted">{formatJalaliDateTime(new Date(r.departureAt))}</div>
                <div className="muted">
                  {formatToman(r.fareToman)}، {toPersianDigits(r.seatsAvailable)} از {toPersianDigits(r.seatsTotal)} صندلی خالی{r.vehicle ? `، ${r.vehicle.makeModel}` : ""}
                </div>
              </div>
              <div className="row">
                <Badge tone={TONE[r.status]}>{STATUS_LABELS[r.status]}</Badge>
                {r.status === "published" && !started ? (
                  <Button variant="ghost" size="sm" loading={busyId === r.id} onClick={() => act(r.id, "cancel")}>
                    لغو سفر
                  </Button>
                ) : null}
                {r.status === "published" && started ? (
                  <Button variant="secondary" size="sm" loading={busyId === r.id} onClick={() => act(r.id, "complete")}>
                    پایان سفر
                  </Button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
