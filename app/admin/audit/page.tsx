import { notFound } from "next/navigation";
import { AdminNav } from "../../../components/admin/AdminNav";
import { formatJalaliDateTime } from "../../../lib/calendar";
import { listAuditLogs } from "../../../server/admin/service";
import { requireStaffPage } from "../../../server/admin/guard";
import { getContainer } from "../../../server/container";

export const metadata = { title: "لاگ ممیزی | مدیریت", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const staff = await requireStaffPage();
  const r = await listAuditLogs(await getContainer(), staff);
  if (!r.ok) notFound(); // ناظر لاگ را نمی‌بیند
  return (
    <div className="page-wide">
      <h1 style={{ fontSize: "1.8rem" }}>لاگ ممیزی</h1>
      <AdminNav isAdmin />
      {r.value.length === 0 ? <p className="muted">هنوز رویدادی ثبت نشده است.</p> : (
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {r.value.map((l) => (
            <li key={l.id} className="card">
              <strong dir="ltr" style={{ textAlign: "start" }}>{l.action}</strong>
              <span className="muted">{l.actorFirstName}، {formatJalaliDateTime(new Date(l.createdAt))}، {l.targetType}</span>
              {l.reason ? <span>{l.reason}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
