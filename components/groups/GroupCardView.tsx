import Link from "next/link";
import { Badge } from "../ui/Card";
import { formatJalaliDateTime } from "../../lib/calendar";
import { toPersianDigits } from "../../lib/i18n/digits";
import type { GroupView } from "../../server/groups/service";
import { GROUP_STATUS } from "./labels";

export function GroupCardView({ g }: { g: GroupView }) {
  const st = GROUP_STATUS[g.status] ?? { label: g.status, tone: "neutral" as const };
  return (
    <Link href={`/groups/${g.id}`} className="card ride-card" aria-label={`گروه تاکسی از ${g.originLabel} به ${g.destLabel}`}>
      <div className="list-card">
        <div className="route-line">{g.originLabel} <span aria-hidden="true">←</span> {g.destLabel}</div>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <div className="muted">{formatJalaliDateTime(new Date(g.departureAt))}</div>
      <div className="row">
        <Badge tone={g.confirmedCount >= g.targetSize ? "warning" : "success"} icon={false}>{toPersianDigits(g.confirmedCount)} از {toPersianDigits(g.targetSize)} نفر</Badge>
        <span className="muted">سازنده: {g.creatorFirstName}{g.creatorUniversity ? `، ${g.creatorUniversity}` : ""}</span>
      </div>
    </Link>
  );
}
