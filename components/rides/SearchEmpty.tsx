import Link from "next/link";
import { Icon } from "../ui/Icon";

/** حالت «سفری پیدا نشد»: تصویر تزئینی + پیشنهادهای عملی (بدون وعده‌ی قابلیت‌هایی که وجود ندارد) */
export function SearchEmpty({ origin, destination, hasFilters }: { origin: string; destination: string; hasFilters: boolean }) {
  const o = origin.trim();
  const d = destination.trim();
  const hrefOf = (p: Record<string, string>) => `/search?${new URLSearchParams(p).toString()}`;
  return (
    <div className="card empty-search stack" role="status">
      <svg className="empty-art" viewBox="0 0 220 120" aria-hidden="true" focusable="false">
        <path d="M0 96 C 40 70, 80 100, 120 84 C 160 68, 190 96, 220 80 V120 H0z" fill="var(--blue-100)" />
        <path d="M0 108 C 50 90, 90 112, 130 100 C 170 88, 200 108, 220 98 V120 H0z" fill="var(--blue-200)" />
        <circle cx="176" cy="30" r="14" fill="#f6c453" opacity="0.9" />
        <path d="M30 96 V66 M30 74 l-10 -12 M30 66 l10 -14" stroke="var(--blue-300)" strokeWidth="3" strokeLinecap="round" fill="none" />
        <g stroke="var(--ink-faint)" strokeWidth="2" strokeDasharray="4 5" fill="none" strokeLinecap="round">
          <path d="M60 88 C 90 40, 130 40, 160 82" />
        </g>
        <circle cx="60" cy="88" r="5" fill="var(--blue-600)" />
        <path d="M160 82 l0 -14 l12 4 l-12 5" fill="#c0392b" stroke="#c0392b" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <h2 style={{ fontSize: "1.2rem" }}>سفری با این مشخصات پیدا نشد</h2>
      <p className="muted">می‌توانید فیلترها را سبک‌تر کنید، مسیرهای نزدیک را ببینید، یا خودتان سفر ثبت کنید تا همسفران پیدا شوند.</p>
      <div className="row empty-actions">
        {o && d ? <Link className="btn btn-secondary btn-sm" href={hrefOf({ origin: o })}>همه‌ی سفرهای از {o}</Link> : null}
        {o && d ? <Link className="btn btn-secondary btn-sm" href={hrefOf({ destination: d })}>همه‌ی سفرهای به {d}</Link> : null}
        {d && !o ? <Link className="btn btn-secondary btn-sm" href={hrefOf({ origin: d })}>سفرهای از {d}</Link> : null}
        {hasFilters ? <Link className="btn btn-secondary btn-sm" href="/search">پاک‌کردن فیلترها</Link> : null}
        <Link className="btn btn-sm" href="/rides/new">
          <Icon name="plus" />
          ثبت سفر
        </Link>
      </div>
    </div>
  );
}
