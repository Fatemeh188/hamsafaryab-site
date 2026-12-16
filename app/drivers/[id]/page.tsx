import { notFound } from "next/navigation";
import { ReportButton } from "../../../components/reviews/ReportButton";
import { RideCardView } from "../../../components/rides/RideCardView";
import { Avatar } from "../../../components/ui/Avatar";
import { Alert, Badge, Stat } from "../../../components/ui/Card";
import { formatJalaliDate, instantToJalaliLocal } from "../../../lib/calendar";
import { toPersianDigits } from "../../../lib/i18n/digits";
import { getPublicDriverProfile } from "../../../server/drivers/public";
import { getContainer } from "../../../server/container";
import { getCurrentAuth } from "../../../server/current-user";
import { MIN_REVIEWS_FOR_AVERAGE } from "../../../server/reviews/service";

export const dynamic = "force-dynamic";
// نمایه‌ی افراد در موتورهای جستجو ایندکس نمی‌شود
export const metadata = { title: "نمایه‌ی راننده", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getContainer();
  const viewer = await getCurrentAuth();
  const d = await getPublicDriverProfile(c, id);
  if (!d) notFound();

  return (
    <div className="page-wide">
      <header className="profile-head">
        <Avatar name={d.firstName} size="lg" />
        <div className="stack" style={{ gap: 6 }}>
          <h1 style={{ fontSize: "1.8rem" }}>راننده: {d.firstName}</h1>
          <div className="row">
            {d.verified ? <Badge tone="success">دانشجوی تأییدشده</Badge> : null}
            {d.university ? <span className="muted">{d.university}</span> : null}
          </div>
        </div>
      </header>

      <section className="driver-stats" aria-label="آمار راننده">
        <Stat icon="star" value={d.rating.avg !== null ? toPersianDigits(d.rating.avg) : "—"} label={d.rating.count > 0 ? `میانگین امتیاز (${toPersianDigits(d.rating.count)} نظر)` : "میانگین امتیاز"} />
        <Stat icon="check" value={toPersianDigits(d.completedRides)} label="سفر انجام‌شده" />
        <Stat icon="user" value={toPersianDigits(d.memberSinceYear)} label="عضو از سال" />
      </section>
      {d.rating.avg === null ? <Alert tone="info">میانگین امتیاز و نظرها از {toPersianDigits(MIN_REVIEWS_FOR_AVERAGE)} نظر به بالا نمایش داده می‌شود.</Alert> : null}

      {d.reviews.length > 0 ? (
        <section className="stack" aria-label="نظرهای همسفران">
          <h2 style={{ fontSize: "1.3rem" }}>نظر همسفران</h2>
          {d.reviews.map((r) => (
            <div key={`${r.createdAt}-${r.reviewerFirstName}`} className="card stack" style={{ gap: 6 }}>
              <div className="review-head">
                <Avatar name={r.reviewerFirstName} size="sm" />
                <strong>{r.reviewerFirstName}</strong>
                <Badge tone="neutral" icon="star">{toPersianDigits(r.rating)} از ۵</Badge>
                <span className="muted">{formatJalaliDate(instantToJalaliLocal(new Date(r.createdAt)))}</span>
              </div>
              {r.comment ? <p>{r.comment}</p> : null}
            </div>
          ))}
        </section>
      ) : null}

      <section className="stack" aria-label="سفرهای پیش‌رو">
        <h2 style={{ fontSize: "1.3rem" }}>سفرهای پیش‌رو</h2>
        {d.upcoming.length === 0 ? <p className="muted">این راننده فعلاً سفر بازی ندارد.</p> : d.upcoming.map((r) => <RideCardView key={r.id} ride={r} />)}
      </section>

      {viewer?.id !== d.id ? <ReportButton targetType="user" targetId={d.id} loggedIn={!!viewer} /> : null}
    </div>
  );
}
