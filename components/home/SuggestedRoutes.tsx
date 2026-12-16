import Link from "next/link";
import type { SuggestedForUser } from "../../server/home/suggested";

const href = (from: string, to: string): string => `/search?${new URLSearchParams({ origin: from, destination: to }).toString()}`;

/** «مسیرهای پیشنهادی برای دانشگاه شما»: فقط برای کاربر واردشده؛ هر مورد به جستجوی همان مسیر می‌رود. */
export function SuggestedRoutes({ data }: { data: SuggestedForUser }) {
  const groups = [
    { key: "intercity", title: `بین‌شهری از/به ${data.cityName}`, items: data.intercity },
    { key: "city", title: `داخل ${data.cityName}`, items: data.city },
  ].filter((g) => g.items.length > 0);
  if (groups.length === 0) return null;
  return (
    <section className="section" aria-labelledby="suggested-title">
      <div className="section-head">
        <h2 id="suggested-title">مسیرهای پیشنهادی برای تو</h2>
      </div>
      <p className="muted suggest-sub">بر اساس دانشگاهت: {data.universityName}</p>
      <div className="suggest-groups">
        {groups.map((g) => (
          <div key={g.key} className="suggest-group">
            <h3 className="suggest-title">{g.title}</h3>
            <ul className="suggest-list">
              {g.items.map((r) => (
                <li key={`${r.from}|${r.to}`}>
                  <Link className="suggest-chip" data-scope={g.key} href={href(r.from, r.to)} aria-label={`جستجوی سفر از ${r.from} به ${r.to}`}>
                    <span>{r.from}</span>
                    <span aria-hidden="true">←</span>
                    <span>{r.to}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
