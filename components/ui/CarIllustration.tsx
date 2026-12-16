/**
 * تصویرسازی خودرو (SVG خودساخته)؛ رنگ بدنه از «رنگ خودرو»ی ثبت‌شده و شکل از «نوع» می‌آید.
 * عکس واقعی خودرو یا پلاک در کار نیست. تزئینی و پنهان از صفحه‌خوان.
 */
import { carColorHex } from "../../lib/ui/car";

export type CarCategory = "sedan" | "economy" | "luxury";

// شکل‌ها در جهت راست‌رو رسم شده‌اند و با آینه به سمت چپ (جهت فلش مسیر در رابط فارسی) برمی‌گردند
const SHAPES: Record<CarCategory, { body: string; cabin: string }> = {
  economy: {
    body: "M10 72 Q10 58 26 56 L50 52 L68 34 Q72 30 80 30 L134 30 Q142 30 148 38 L158 52 L176 56 Q192 58 192 72 L192 76 Q192 80 188 80 L14 80 Q10 80 10 76 Z",
    cabin: "M76 52 L88 36 L106 36 L106 52 Z M112 52 L112 36 L132 36 L146 52 Z",
  },
  sedan: {
    body: "M8 72 Q8 58 24 56 L52 52 L72 34 Q76 30 84 30 L122 30 Q130 30 138 38 L152 52 L180 56 Q194 58 194 72 L194 76 Q194 80 190 80 L12 80 Q8 80 8 76 Z",
    cabin: "M80 52 L92 36 L108 36 L108 52 Z M114 52 L114 36 L126 36 L140 52 Z",
  },
  luxury: {
    body: "M6 72 Q6 60 22 57 L58 52 L82 38 Q88 34 96 34 L124 34 Q134 34 142 42 L156 52 L184 57 Q196 59 196 72 L196 76 Q196 80 192 80 L10 80 Q6 80 6 76 Z",
    cabin: "M88 52 L98 40 L110 40 L110 52 Z M116 52 L116 40 L128 40 L142 52 Z",
  },
};

export function CarIllustration({ color, category = "economy", size = 120 }: { color: string; category?: CarCategory; size?: number }) {
  const shape = SHAPES[category] ?? SHAPES.economy;
  const fill = carColorHex(color);
  return (
    <svg className="car-illu" viewBox="0 0 200 96" width={size} height={size * 0.48} aria-hidden="true" focusable="false">
      <g transform="translate(200 0) scale(-1 1)">
        <ellipse cx="100" cy="88" rx="86" ry="6" fill="rgba(13,43,110,0.14)" />
        <path d={shape.body} fill={fill} stroke="rgba(13,43,110,0.28)" strokeWidth="1.5" strokeLinejoin="round" />
        <path d={shape.cabin} fill="#cfe3ff" fillOpacity="0.92" stroke="rgba(13,43,110,0.25)" strokeWidth="1" />
        <rect x="182" y="62" width="9" height="5" rx="2" fill="#fff7c2" />
        <rect x="9" y="62" width="7" height="5" rx="2" fill="#e25d5d" />
        {category === "luxury" ? <path d="M30 64 H170" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" /> : null}
        <path d="M34 80 A19 19 0 0 1 72 80 Z" fill="#1b1f27" />
        <path d="M128 80 A19 19 0 0 1 166 80 Z" fill="#1b1f27" />
        <circle cx="53" cy="80" r="13" fill="#2a2f3a" />
        <circle cx="53" cy="80" r="6" fill="#aeb7c6" />
        <circle cx="147" cy="80" r="13" fill="#2a2f3a" />
        <circle cx="147" cy="80" r="6" fill="#aeb7c6" />
      </g>
    </svg>
  );
}
