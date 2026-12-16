import { notFound } from "next/navigation";
import { ReportButton } from "../../../components/reviews/ReportButton";
import { GroupActions } from "../../../components/groups/GroupActions";
import { GROUP_STATUS } from "../../../components/groups/labels";
import { Badge, Card, CardTitle } from "../../../components/ui/Card";
import { formatJalaliDateTime } from "../../../lib/calendar";
import { toPersianDigits } from "../../../lib/i18n/digits";
import { getContainer } from "../../../server/container";
import { getCurrentAuth } from "../../../server/current-user";
import { getGroupDetail } from "../../../server/groups/service";
import { RouteMap } from "../../../components/map/RouteMap";
import { mapConfigFromEnv, resolveRoutePoints } from "../../../server/map/provider";

export const metadata = { title: "گروه تاکسی" };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentAuth();
  const c = await getContainer();
  const g = await getGroupDetail(c, user?.id ?? null, id);
  if (!g) notFound();
  const mapCfg = mapConfigFromEnv(c.env);
  const points = mapCfg.mode !== "schematic" ? await resolveRoutePoints(c, g.originLabel, g.destLabel) : null;
  const st = GROUP_STATUS[g.status] ?? { label: g.status, tone: "neutral" as const };
  return (
    <div className="page-wide">
      <div className="detail-grid">
        <section className="card stack">
          <div className="list-card">
            <h1 style={{ fontSize: "1.6rem" }}>{g.originLabel} <span aria-hidden="true">←</span> {g.destLabel}</h1>
            <Badge tone={st.tone}>{st.label}</Badge>
          </div>
          <dl className="preview-list">
            <div><dt>زمان حرکت</dt><dd>{formatJalaliDateTime(new Date(g.departureAt))}</dd></div>
            <div><dt>ظرفیت</dt><dd>{toPersianDigits(g.confirmedCount)} از {toPersianDigits(g.targetSize)} نفر</dd></div>
            <div><dt>سازنده</dt><dd>{g.creatorFirstName}{g.creatorUniversity ? `، ${g.creatorUniversity}` : ""}</dd></div>
          </dl>
          <RouteMap originLabel={g.originLabel} destLabel={g.destLabel} config={mapCfg} points={points} />
          {g.notes ? <p>{g.notes}</p> : null}
          {g.members ? (
            <Card>
              <CardTitle icon="users">اعضا</CardTitle>
              <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
                {g.members.map((m, i) => <li key={i}>{m.firstName}{m.university ? `، ${m.university}` : ""}{m.isCreator ? " (سازنده)" : ""}</li>)}
              </ul>
            </Card>
          ) : <p className="muted">فهرست اعضا فقط برای اعضای گروه نمایش داده می‌شود.</p>}
        </section>
        <aside className="stack">
          <GroupActions g={g} loggedIn={!!user} />
          {g.viewer.role !== "creator" ? <ReportButton targetType="group" targetId={g.id} loggedIn={!!user} /> : null}
        </aside>
      </div>
    </div>
  );
}
