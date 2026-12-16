import Link from "next/link";
import { Avatar } from "../ui/Avatar";
import { Icon, type IconName } from "../ui/Icon";
import { toPersianDigits } from "../../lib/i18n/digits";
import type { HomeHighlights } from "../../server/home/highlights";

const stars = (n: number) => `${"★".repeat(n)}${"☆".repeat(5 - n)}`;

/** نوار آمار واقعی (فقط وقتی داده هست) */
export function StatsStrip({ stats }: { stats: NonNullable<HomeHighlights["stats"]> }) {
  const items: Array<{ icon: IconName; n: number; label: string }> = [
    { icon: "car", n: stats.openRides, label: "سفر باز" },
    { icon: "check", n: stats.completedRides, label: "سفر انجام‌شده" },
    { icon: "users", n: stats.members, label: "عضو فعال" },
  ];
  return (
    <section className="section" aria-label="آمار همسفریاب">
      <ul className="stats-strip">
        {items.map((i) => (
          <li key={i.label} className="stat">
            <Icon name={i.icon} />
            <span className="stat-value">{toPersianDigits(i.n)}</span>
            <span className="muted">{i.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** نظرهای واقعی همسفران (راننده‌هایی که ≥۳ نظر دارند)؛ نام کوچک فقط */
export function HomeReviews({ reviews }: { reviews: HomeHighlights["reviews"] }) {
  return (
    <section className="section" aria-labelledby="reviews-title">
      <div className="section-head">
        <h2 id="reviews-title">همسفران چه می‌گویند؟</h2>
      </div>
      <div className="quote-grid">
        {reviews.map((r) => (
          <figure key={r.driverId} className="card quote">
            <div className="quote-stars" role="img" aria-label={`امتیاز ${toPersianDigits(r.rating)} از ۵`}>
              {stars(r.rating)}
            </div>
            <blockquote>{r.comment}</blockquote>
            <figcaption className="driver-line">
              <Avatar name={r.reviewerFirstName} size="sm" />
              <span>
                {r.reviewerFirstName} · سفر با <Link href={`/drivers/${r.driverId}`}>{r.driverFirstName}</Link>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
