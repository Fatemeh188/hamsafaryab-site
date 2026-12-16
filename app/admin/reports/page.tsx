import { AdminNav } from "../../../components/admin/AdminNav";
import { ReportsQueue } from "../../../components/admin/ReportsQueue";
import { Alert } from "../../../components/ui/Card";
import { listReportsForStaff } from "../../../server/admin/service";
import { requireStaffPage } from "../../../server/admin/guard";
import { getContainer } from "../../../server/container";

export const metadata = { title: "گزارش‌ها | مدیریت", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const staff = await requireStaffPage();
  let r;
  try { r = await listReportsForStaff(await getContainer(), staff, "open"); } catch { r = null; }
  return (
    <div className="page-wide">
      <h1 style={{ fontSize: "1.8rem" }}>گزارش‌های باز</h1>
      <AdminNav isAdmin={staff.role === "admin"} />
      {r?.ok ? <ReportsQueue items={r.value} isAdmin={staff.role === "admin"} /> : <Alert tone="danger">بارگذاری ممکن نشد.</Alert>}
    </div>
  );
}
