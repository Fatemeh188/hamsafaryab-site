import { AdminNav } from "../../../components/admin/AdminNav";
import { VerificationQueue } from "../../../components/admin/VerificationQueue";
import { Alert } from "../../../components/ui/Card";
import { listVerificationQueue } from "../../../server/admin/service";
import { requireStaffPage } from "../../../server/admin/guard";
import { getContainer } from "../../../server/container";

export const metadata = { title: "احراز دانشجویی | مدیریت", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const staff = await requireStaffPage();
  let r;
  try { r = await listVerificationQueue(await getContainer(), staff); } catch { r = null; }
  return (
    <div className="page-wide">
      <h1 style={{ fontSize: "1.8rem" }}>صف احراز دانشجویی</h1>
      <AdminNav isAdmin={staff.role === "admin"} />
      {r?.ok ? <VerificationQueue items={r.value} /> : <Alert tone="danger">بارگذاری ممکن نشد.</Alert>}
    </div>
  );
}
