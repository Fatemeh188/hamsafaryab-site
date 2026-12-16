import { notFound } from "next/navigation";
import { ReportButton } from "../../../components/reviews/ReportButton";
import { Avatar } from "../../../components/ui/Avatar";
import { Alert, Badge, Stat } from "../../../components/ui/Card";
import { formatJalaliDate, instantToJalaliLocal } from "../../../lib/calendar";
import { toPersianDigits } from "../../../lib/i18n/digits";
import { getContainer } from "../../../server/container";
import { getCurrentAuth } from "../../../server/current-user";
import { MIN_REVIEWS_FOR_AVERAGE } from "../../../server/reviews/service";
import { getPublicStudentProfile } from "../../../server/users/student-profile";

export const dynamic = "force-dynamic";
export const metadata = { title: "نمایه‌ی دانشجو", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getContainer();
  const viewer = await getCurrentAuth();
  const s = await getPublicStudentProfile(c, viewer?.id ?? null, id);
  if (!s) notFound();

  return (
    <div className="page-wide">
      <header className="profile-head">
        <Avatar name={s.firstName} size="lg" />
        <div className="stack" style={{ gap: 6 }}>
          <h1 style={{ fontSize: "1.8rem" }}>{s.firstName}</h1>
          <div className="row">
            {s.verified ? <Badge tone="success">دانشجوی تأییدشده</Badge> : null}
            {s.university ? <span className="muted">{s.university}</span> : null}
          </div>
        </div>
      </header>

      <section className="driver-stats" aria-label="آمار">
        <Stat icon="star" value={s.rating.avg !== null ? toPersianDigits(s.rating.avg) : "—"} label={s.rating.count > 0 ? `میانگین امتیاز (${toPersianDigits(s.rating.count)} نظر)` : "میانگین امتیاز"} />
        <Stat icon="check" value={toPersianDigits(s.driverTrips)} label="سفر به‌عنوان راننده" />
        <Stat icon="user" value={toPersianDigits(s.passengerTrips)} label="سفر به‌عنوان مسافر" />
      </section>
      {s.rating.avg === null ? <Alert tone="info">میانگین امتیاز و نظرها از {toPersianDigits(MIN_REVIEWS_FOR_AVERAGE)} نظر به بالا نمایش داده می‌شود.</Alert> : null}
      <p className="muted">عضو از سال {toPersianDigits(s.memberSinceYear)}</p>

      {s.reviews.length > 0 ? (
        <section className="stack" aria-label="نظرها">
          <h2 style={{ fontSize: "1.3rem" }}>نظرها درباره‌ی {s.firstName}</h2>
          {s.reviews.map((r) => (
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

      {!s.isSelf ? <ReportButton targetType="user" targetId={s.id} loggedIn /> : null}
    </div>
  );
}
