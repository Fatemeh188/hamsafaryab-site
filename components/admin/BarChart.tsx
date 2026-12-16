import { toPersianDigits } from "../../lib/i18n/digits";

export interface ChartPoint {
  label: string;
  n: number;
}

const W = 640;
const H = 180;
const PAD = { top: 12, bottom: 28, inline: 8 };

/**
 * نمودار میله‌ای SVG کاملاً سروری (بدون JS و بدون کتابخانه).
 * جهت زمان هم‌جهت با خواندن فارسی است: قدیمی‌ترین روز راست، تازه‌ترین چپ.
 * دسترس‌پذیر: `role="img"` با خلاصه‌ی متنی + جدول داده‌ها در `<details>`.
 */
export function BarChart({ title, points }: { title: string; points: ChartPoint[] }) {
  const total = points.reduce((a, p) => a + p.n, 0);
  const max = Math.max(1, ...points.map((p) => p.n));
  const best = points.reduce((a, p) => (p.n > a.n ? p : a), points[0] ?? { label: "—", n: 0 });
  const plotW = W - PAD.inline * 2;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(1, points.length);
  const barW = Math.max(1, slot * 0.7);
  const summary = `${title}: مجموع ${toPersianDigits(total)} در ${toPersianDigits(points.length)} روز${total > 0 ? `؛ بیشترین ${toPersianDigits(best.n)} در ${best.label}` : ""}`;
  const tickAt = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);

  return (
    <figure className="chart-figure">
      <figcaption>
        <strong>{title}</strong> <span className="muted">(مجموع {toPersianDigits(total)})</span>
      </figcaption>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} preserveAspectRatio="xMidYMid meet">
        <line className="chart-axis" x1={PAD.inline} x2={W - PAD.inline} y1={H - PAD.bottom} y2={H - PAD.bottom} />
        <text className="chart-text" x={W - PAD.inline} y={PAD.top - 2} textAnchor="end">{toPersianDigits(max)}</text>
        {points.map((p, i) => {
          const h = (p.n / max) * plotH;
          const x = W - PAD.inline - (i + 1) * slot + (slot - barW) / 2; // i=0 (قدیمی‌ترین) سمت راست
          return (
            <rect key={p.label + i} className="chart-bar" x={x} y={H - PAD.bottom - h} width={barW} height={Math.max(p.n > 0 ? 1 : 0, h)} rx="2">
              <title>{`${p.label}: ${toPersianDigits(p.n)}`}</title>
            </rect>
          );
        })}
        {points.map((p, i) =>
          tickAt.has(i) ? (
            <text key={`t${i}`} className="chart-text" x={W - PAD.inline - (i + 0.5) * slot} y={H - 10} textAnchor="middle">{p.label}</text>
          ) : null,
        )}
      </svg>
      <details>
        <summary>جدول داده‌ها</summary>
        <table className="chart-table">
          <thead><tr><th scope="col">روز</th><th scope="col">تعداد</th></tr></thead>
          <tbody>
            {points.map((p, i) => (
              <tr key={p.label + i}><th scope="row">{p.label}</th><td>{toPersianDigits(p.n)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
