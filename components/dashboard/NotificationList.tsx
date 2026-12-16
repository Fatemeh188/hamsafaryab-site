"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Badge } from "../ui/Card";
import { Button } from "../ui/Button";
import { formatJalaliDateTime } from "../../lib/calendar";
import { api, type ApiError } from "../auth/api";
import { PageBanner } from "../layout/PageBanner";
import { EmptyState } from "../ui/EmptyState";

export interface NotificationRow { id: string; text: string; href: string | null; read: boolean; createdAt: string }

export function NotificationList({ items }: { items: NotificationRow[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const unread = items.filter((i) => !i.read).length;

  async function mark(ids: "all" | string[]) {
    setBusy(true);
    setError(null);
    try {
      await api("/api/notifications/read", { method: "POST", json: { ids } });
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <div className="page-wide">
      <PageBanner title="اعلان‌ها" subtitle="درخواست‌ها و تغییر وضعیت سفرهای شما اینجا می‌آید." art="request">
        {unread > 0 ? <Button variant="secondary" size="sm" loading={busy} onClick={() => mark("all")}>همه را خوانده‌شده کن</Button> : null}
      </PageBanner>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {items.length === 0 ? (
        <EmptyState art="request" title="اعلانی ندارید" text="وقتی کسی درخواست بدهد یا وضعیت درخواست شما تغییر کند، اینجا می‌بینید." />
      ) : (
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {items.map((i) => (
            <li key={i.id} className="card list-card" style={i.read ? undefined : { borderInlineStartWidth: 4 }}>
              <div className="stack" style={{ gap: 2 }}>
                {i.href ? <Link href={i.href} onClick={() => (i.read ? null : void mark([i.id]))}>{i.text}</Link> : <span>{i.text}</span>}
                <span className="muted">{formatJalaliDateTime(new Date(i.createdAt))}</span>
              </div>
              {i.read ? null : <Badge tone="info" icon={false}>جدید</Badge>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
