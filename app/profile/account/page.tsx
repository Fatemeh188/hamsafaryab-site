import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardTitle } from "../../../components/ui/Card";
import { DeleteAccount } from "../../../components/profile/DeleteAccount";
import { ACCOUNT_POLICY } from "../../../lib/account";
import { toPersianDigits } from "../../../lib/i18n/digits";
import { getContainer } from "../../../server/container";
import { getCurrentAuth } from "../../../server/current-user";
import { getDeletionStatus } from "../../../server/account/service";

export const metadata = { title: "حساب و داده‌ها", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await getCurrentAuth();
  if (!user) redirect(`/auth?next=${encodeURIComponent("/profile/account")}`);
  const deletion = await getDeletionStatus(await getContainer(), user);

  return (
    <div className="page-wide">
      <h1 style={{ fontSize: "1.8rem" }}>حساب و داده‌ها</h1>
      <p><Link href="/profile">← بازگشت به پروفایل</Link></p>

      <Card>
        <CardTitle icon="download">دانلود داده‌های من</CardTitle>
        <p className="muted">یک فایل JSON از اطلاعات خودتان: پروفایل، خودروها، سفرها و درخواست‌ها، نظرها، پیام‌ها و گزارش‌هایی که ثبت کرده‌اید. اطلاعات شخصی دیگران و تصویر کارت در آن نیست. حداکثر {toPersianDigits(ACCOUNT_POLICY.exportsPerDay)} بار در روز.</p>
        <div className="row"><a className="btn btn-secondary" href="/api/me/export" download>دانلود فایل داده‌ها</a></div>
      </Card>

      <Card>
        <CardTitle icon="alert">حذف حساب</CardTitle>
        <DeleteAccount initialScheduledAt={deletion?.scheduledAt ?? null} canDelete={user.role === "student"} />
      </Card>
    </div>
  );
}
