import Link from "next/link";
import { AdminNav } from "../../components/admin/AdminNav";
import { toPersianDigits } from "../../lib/i18n/digits";
import { adminCounts } from "../../server/admin/service";
import { requireStaffPage } from "../../server/admin/guard";
import { getContainer } from "../../server/container";

export const metadata = { title: "مدیریت", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const staff = await requireStaffPage();
  const r = await adminCounts(await getContainer(), staff);
  const n = r.ok ? r.value : { openReports: 0, pendingVerifications: 0 };
  return (
    <div className="page-wide">
      <h1 style={{ fontSize: "1.8rem" }}>پنل مدیریت ({staff.role === "admin" ? "ادمین" : "ناظر"})</h1>
      <AdminNav isAdmin={staff.role === "admin"} />
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))" }}>
        <Link href="/admin/reports" className="stat"><span className="stat-value">{toPersianDigits(n.openReports)}</span><span className="stat-label">گزارش باز</span></Link>
        <Link href="/admin/verifications" className="stat"><span className="stat-value">{toPersianDigits(n.pendingVerifications)}</span><span className="stat-label">مدرک در انتظار</span></Link>
      </div>
    </div>
  );
}
