/** صحنه‌ی تزئینی اصلی (تپه و درخت)؛ فقط تزئینی و از صفحه‌خوان پنهان */
export function Scenery() {
  const tree = (x: number, s: number, c: string) => (
    <g transform={`translate(${x} ${200 - 60 * s}) scale(${s})`} fill={c}>
      <path d="M0 60 L16 20 L32 60z" />
      <path d="M2 40 L16 8 L30 40z" />
      <rect x="14" y="58" width="4" height="12" fill="#6b7fa8" />
    </g>
  );
  return (
    <svg className="scenery" viewBox="0 0 1200 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <path d="M0 140 C 200 90, 380 150, 600 120 C 820 90, 1000 150, 1200 110 V200 H0z" fill="#bcd3f7" />
      <path d="M0 165 C 240 125, 420 175, 640 150 C 860 125, 1020 175, 1200 150 V200 H0z" fill="#a5c2f2" />
      {tree(80, 1, "#7da4ea")}
      {tree(140, 0.7, "#8fb2ee")}
      {tree(1040, 0.9, "#7da4ea")}
      {tree(1100, 1.1, "#6f98e4")}
      {tree(1150, 0.7, "#8fb2ee")}
      <path d="M0 188 H1200 V200 H0z" fill="#8fb0ec" />
    </svg>
  );
}
