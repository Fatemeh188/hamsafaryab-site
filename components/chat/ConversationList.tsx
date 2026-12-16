import Link from "next/link";
import { Badge } from "../ui/Card";
import { formatJalaliDateTime } from "../../lib/calendar";
import { toPersianDigits } from "../../lib/i18n/digits";
import type { ConversationSummary } from "../../server/chat/service";
import { PageBanner } from "../layout/PageBanner";
import { EmptyState } from "../ui/EmptyState";

export function ConversationList({ items }: { items: ConversationSummary[] }) {
  return (
    <div className="page-wide">
      <PageBanner title="پیام‌ها" subtitle="گفتگو برای سفرها و گروه‌هایی فعال است که در آن‌ها عضو تأییدشده هستید." art="chat" />
      {items.length === 0 ? (
        <EmptyState art="chat" title="هنوز گفتگویی ندارید" text="پس از تأیید درخواستتان در یک سفر یا گروه، گفتگو اینجا باز می‌شود.">
          <Link href="/search" className="btn">جستجوی سفر</Link>
        </EmptyState>
      ) : (
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {items.map((c) => (
            <li key={c.id}>
              <Link href={`/messages/${c.id}`} className="card list-card" style={{ textDecoration: "none", color: "inherit" }}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="route-line">{c.title}</span>
                  <span className="muted">
                    {c.kind === "group" ? "گروه تاکسی" : "سفر"}، {toPersianDigits(c.memberCount)} عضو
                    {c.last ? ` — ${c.last.mine ? "شما: " : ""}${c.last.body}` : ""}
                  </span>
                  <span className="muted">{formatJalaliDateTime(new Date(c.last?.createdAt ?? c.departureAt))}</span>
                </div>
                <div className="row">
                  {!c.open ? <Badge tone="neutral" icon={false}>بسته</Badge> : null}
                  {c.unread > 0 ? <Badge tone="info" icon={false}>{toPersianDigits(c.unread)} جدید</Badge> : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
