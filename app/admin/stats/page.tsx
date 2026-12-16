import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminNav } from "../../../components/admin/AdminNav";
import { BarChart } from "../../../components/admin/BarChart";
import { toPersianDigits } from "../../../lib/i18n/digits";
import { getAdminStats, STATS_POLICY } from "../../../server/admin/stats";
import { requireStaffPage } from "../../../server/admin/guard";
import { getContainer } from "../../../server/container";

export const metadata = { title: "آمار | مدیریت", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const LABELS: Record<string, Record<string, string>> = {
  rides: { draft: "پیش‌نویس", published: "منتشرشده", completed: "پایان‌یافته", cancelled: "لغوشده" },
  requests: { pending: "در انتظار", accepted: "تأییدشده", rejected: "ردشده", withdrawn: "انصرافی", cancelled: "لغوشده", expired: "منقضی" },
  reports: { open: "باز", in_review: "در بررسی", resolved: "حل‌شده", dismissed: "ردشده" },
  verification: { not_submitted: "ارسال‌نشده", pending: "در انتظار", approved: "تأییدشده", rejected: "ردشده", needs_correction: "نیازمند اصلاح" },
  groups: { open: "باز", ready: "آماده", ordered: "سفارش‌داده‌شده", completed: "پایان‌یافته", cancelled: "لغوشده" },
};
const TITLES: Record<string, string> = { rides: "سفرها", requests: "درخواست‌ها", reports: "گزارش‌ها", verification: "احراز دانشجویی", groups: "گروه‌های تاکسی" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage();
  const raw = await searchParams;
  const days = Array.isArray(raw.days) ? raw.days[0] : raw.days;
  const r = await getAdminStats(await getContainer(), staff, days);
  if (!r.ok) notFound(); // ناظر آمار را نمی‌بیند
  const s = r.value;

  return (
    <div className="page-wide">
      <h1 style={{ fontSize: "1.8rem" }}>آمار پلتفرم</h1>
      <AdminNav isAdmin />
      <nav className="row" aria-label="بازه‌ی زمانی">
        {STATS_POLICY.ranges.map((d) => (
          <Link key={d} href={`/admin/stats?days=${d}`} className={`btn btn-sm ${d === s.days ? "" : "btn-secondary"}`} aria-current={d === s.days ? "page" : undefined}>
            {toPersianDigits(d)} روز اخیر
          </Link>
        ))}
      </nav>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))" }}>
        <div className="stat"><span className="stat-value">{toPersianDigits(s.users.active)}</span><span className="stat-label">کاربر فعال</span></div>
        <div className="stat"><span className="stat-value">{toPersianDigits(s.breakdown.verification.approved ?? 0)}</span><span className="stat-label">دانشجوی تأییدشده</span></div>
        <div className="stat"><span className="stat-value">{toPersianDigits(s.breakdown.rides.published ?? 0)}</span><span className="stat-label">سفر منتشرشده‌ی فعلی</span></div>
        <div className="stat"><span className="stat-value">{toPersianDigits((s.breakdown.reports.open ?? 0) + (s.breakdown.reports.in_review ?? 0))}</span><span className="stat-label">گزارش باز</span></div>
        <div className="stat"><span className="stat-value">{toPersianDigits(s.users.suspended)}</span><span className="stat-label">حساب تعلیق‌شده</span></div>
        <div className="stat"><span className="stat-value">{toPersianDigits(s.users.deleted)}</span><span className="stat-label">حساب حذف‌شده</span></div>
      </div>

      <BarChart title="کاربران جدید" points={s.series.users} />
      <BarChart title="سفرهای ثبت‌شده" points={s.series.rides} />
      <BarChart title="درخواست‌های سفر" points={s.series.requests} />
      <BarChart title="گزارش‌های تخلف" points={s.series.reports} />

      <section className="stack" aria-label="توزیع وضعیت‌ها">
        <h2 style={{ fontSize: "1.3rem" }}>توزیع وضعیت‌ها (کل دوره)</h2>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
          {Object.keys(LABELS).map((g) => (
            <div key={g} className="card">
              <strong>{TITLES[g]}</strong>
              <dl className="preview-list">
                {Object.entries(LABELS[g]!).map(([k, label]) => (
                  <div key={k}><dt>{label}</dt><dd>{toPersianDigits(s.breakdown[g as keyof typeof s.breakdown][k] ?? 0)}</dd></div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>
      <p className="muted">روزها به وقت تهران حساب می‌شوند. این صفحه فقط شمارش تجمیعی نشان می‌دهد و هیچ اطلاعات شخصی ندارد.</p>
    </div>
  );
}
