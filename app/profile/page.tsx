import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, Card, CardTitle } from "../../components/ui/Card";
import { LogoutAll } from "../../components/dashboard/LogoutAll";
import { formatJalaliDateTime } from "../../lib/calendar";
import { formatToman } from "../../lib/i18n/format";
import { toPersianDigits } from "../../lib/i18n/digits";
import { getContainer } from "../../server/container";
import { getCurrentUser } from "../../server/current-user";
import { getRating } from "../../server/reviews/service";
import { getHistory } from "../../server/dashboard/service";
import { PageBanner } from "../../components/layout/PageBanner";

export const metadata = { title: "پروفایل", robots: { index: false } };
export const dynamic = "force-dynamic";

const VERIFY = {
  not_submitted: { tone: "neutral", text: "ارسال نشده" },
  pending: { tone: "warning", text: "در انتظار بررسی" },
  approved: { tone: "success", text: "تأییدشده" },
  rejected: { tone: "danger", text: "ردشده" },
  needs_correction: { tone: "warning", text: "نیازمند اصلاح" },
} as const;

export default async function Page() {
  const me = await getCurrentUser();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/profile")}`);
  if (!me.onboardingComplete) redirect("/onboarding?next=/profile");
  const v = VERIFY[me.verification.state];
  let history: Awaited<ReturnType<typeof getHistory>> | null = null;
  try {
    history = await getHistory(await getContainer(), me.id);
  } catch {
    history = null;
  }

  let rating: Awaited<ReturnType<typeof getRating>> | null = null;
  try { rating = await getRating(await getContainer(), me.id); } catch { rating = null; }
  return (
    <div className="page-wide">
      <PageBanner title="پروفایل من" subtitle="اطلاعات حساب، احراز و آمار شما." art="chat" />

      <Card>
        <CardTitle icon="user">اطلاعات</CardTitle>
        <dl className="stack" style={{ gap: 6 }}>
          <div><dt className="muted">نام</dt><dd>{me.displayName}</dd></div>
          <div><dt className="muted">دانشگاه</dt><dd>{me.profile?.universityName ?? "—"}</dd></div>
          <div><dt className="muted">رشته</dt><dd>{me.profile?.fieldOfStudy}</dd></div>
          <div><dt className="muted">شماره دانشجویی</dt><dd dir="ltr" style={{ textAlign: "end" }}>{me.profile?.studentNumberMasked}</dd></div>
        </dl>
        <div className="row">
          <Link href="/onboarding?next=/profile" className="btn btn-secondary btn-sm">ویرایش اطلاعات</Link>
          <Link href={`/students/${me.id}`} className="btn btn-secondary btn-sm">نمایه‌ی عمومی من</Link>
        </div>
      </Card>

      <Card>
        <CardTitle icon="shield">تأیید هویت دانشجویی</CardTitle>
        <div className="row"><Badge tone={v.tone}>{v.text}</Badge></div>
        {me.verification.reason ? <p className="muted">دلیل: {me.verification.reason}</p> : null}
        {me.verification.state !== "approved" && me.verification.state !== "pending" ? <Link href="/verification">ارسال / اصلاح مدارک</Link> : null}
      </Card>

      <Card>
        <CardTitle icon="star">امتیاز و نظرها</CardTitle>
        {rating === null || rating.count === 0 ? <p className="muted">هنوز نظری درباره‌ی شما ثبت نشده است.</p> : (
          <div className="stack">
            <p>{rating.avg !== null ? `میانگین ${toPersianDigits(rating.avg)} از ۵ از ${toPersianDigits(rating.count)} نظر` : `${toPersianDigits(rating.count)} نظر (میانگین پس از ۳ نظر نمایش داده می‌شود)`}</p>
            {rating.recent.map((r, i) => <p key={i} className="muted">{toPersianDigits(r.rating)}/۵ — {r.reviewerFirstName}{r.comment ? `: ${r.comment}` : ""}</p>)}
          </div>
        )}
      </Card>

      <Card>
        <CardTitle icon="car">خودروها و سفرها</CardTitle>
        <div className="row">
          <Link href="/vehicles">خودروهای من</Link>
          <Link href="/rides/mine">سفرهای من</Link>
          <Link href="/requests">درخواست‌های من</Link>
        </div>
      </Card>

      <Card>
        <CardTitle icon="clock">تاریخچه</CardTitle>
        {history === null ? <p className="muted">بارگذاری تاریخچه ممکن نشد.</p> : history.drove.length + history.rode.length === 0 ? (
          <p className="muted">هنوز سفر پایان‌یافته‌ای ندارید.</p>
        ) : (
          <div className="stack">
            {history.drove.map((r) => (
              <div key={r.id} className="list-card">
                <Link href={`/rides/${r.id}`} className="route-line">{r.originLabel} <span aria-hidden="true">←</span> {r.destLabel}</Link>
                <span className="muted">راننده، {formatJalaliDateTime(new Date(r.departureAt))}{r.status === "cancelled" ? "، لغوشده" : ""}</span>
              </div>
            ))}
            {history.rode.map((r) => (
              <div key={r.requestId} className="list-card">
                <Link href={`/rides/${r.ride.id}`} className="route-line">{r.ride.originLabel} <span aria-hidden="true">←</span> {r.ride.destLabel}</Link>
                <span className="muted">مسافر، {formatJalaliDateTime(new Date(r.departureAt))}، {formatToman(r.ride.fareToman)}</span>
              </div>
            ))}
            <span className="muted">{toPersianDigits(history.drove.length + history.rode.length)} مورد اخیر</span>
          </div>
        )}
      </Card>

      <Card>
        <CardTitle icon="settings">امنیت حساب</CardTitle>
        <p className="muted">اگر دستگاهی را گم کرده‌اید، از همه‌ی دستگاه‌ها خارج شوید.</p>
        <LogoutAll />
      </Card>

      <Card>
        <CardTitle icon="download">حساب و داده‌ها</CardTitle>
        <p className="muted">داده‌های خودتان را دانلود کنید یا حذف حساب را درخواست دهید.</p>
        <div className="row"><Link href="/profile/account" className="btn btn-secondary btn-sm">دانلود داده‌ها / حذف حساب</Link></div>
      </Card>
    </div>
  );
}
