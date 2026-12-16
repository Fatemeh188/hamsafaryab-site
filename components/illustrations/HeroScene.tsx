import { LOOKS, PersonBody } from "./Person";

/**
 * صحنه‌ی متحرک بالای صفحه‌ی اول: ماشین در جاده با ۳ دانشجو، ابرها، خورشید/ستاره‌ها، افق شهرها.
 * رنگ‌ها از توکن‌های --sc-* می‌آیند (روشن/تاریک)؛ حرکت‌ها فقط وقتی کاربر «کاهش حرکت» نخواسته باشد.
 */
export function HeroScene() {
  return (
    <svg className="hero-scene" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="hs-win-a">
          <path d="M52 38 L70 12 H112 V38Z" />
        </clipPath>
        <clipPath id="hs-win-b">
          <path d="M120 38 V12 H162 L190 38Z" />
        </clipPath>
      </defs>

      <g className="sc-stars">
        {[[90, 40], [210, 90], [330, 36], [470, 70], [640, 30], [780, 84], [930, 44], [1060, 96], [1140, 40]].map(([x, y], i) => (
          <circle key={i} className="star" cx={x} cy={y} r={i % 3 === 0 ? 2.4 : 1.6} style={{ animationDelay: `${i * 0.45}s` }} />
        ))}
      </g>
      <circle className="sc-sun-glow" cx="190" cy="104" r="78" />
      <circle className="sc-sun" cx="190" cy="104" r="44" />

      <g className="cloud c1"><ellipse cx="420" cy="92" rx="58" ry="17" /><ellipse cx="458" cy="82" rx="36" ry="18" /><ellipse cx="392" cy="84" rx="30" ry="14" /></g>
      <g className="cloud c2"><ellipse cx="760" cy="62" rx="48" ry="14" /><ellipse cx="790" cy="54" rx="30" ry="15" /></g>
      <g className="cloud c3"><ellipse cx="1000" cy="118" rx="52" ry="15" /><ellipse cx="1030" cy="108" rx="32" ry="16" /></g>

      <g className="sc-far">
        <path d="M0 300 V262 H40 V236 H62 V262 H96 V250 H126 V300Z" />
        <path d="M300 300 V252 H330 V228 Q348 196 366 228 V252 H396 V300Z" />
        <path d="M410 300 V222 L418 210 L426 222 V300Z" />
        <path d="M440 300 V244 H476 V230 H512 V300Z" />
        <path d="M760 300 V258 H800 V240 Q820 206 840 240 V258 H880 V300Z" />
        <path d="M980 300 V250 H1010 V224 H1036 V250 H1070 V270 H1130 V300Z" />
        <path d="M1130 300 V238 L1138 224 L1146 238 V300Z" />
      </g>
      <path className="sc-hill1" d="M0 292 C180 244 360 300 580 272 C800 244 990 300 1200 262 V420 H0Z" />
      <path className="sc-hill2" d="M0 322 C220 282 420 336 650 308 C880 280 1020 330 1200 300 V420 H0Z" />

      {[[70, 1], [128, 0.7], [1010, 0.9], [1088, 1.15], [1150, 0.75]].map(([x, s], i) => (
        <g key={i} className="tree" transform={`translate(${x} ${316 - 62 * Number(s)}) scale(${s})`}>
          <rect x="14" y="52" width="5" height="16" rx="2" className="sc-trunk" />
          <path className="sc-tree" d="M0 56 L16 14 L33 56Z" />
          <path className="sc-tree" d="M3 38 L16 4 L30 38Z" />
        </g>
      ))}

      <rect className="sc-road" x="0" y="334" width="1200" height="86" />
      <rect className="sc-road-edge" x="0" y="334" width="1200" height="5" />
      <path className="sc-dash" d="M-60 384 H1260" />

      <g transform="translate(484 276)"><g className="hero-car">
        <ellipse className="sc-shadow" cx="120" cy="96" rx="118" ry="7" />
        <path className="car-cabin" d="M40 42 L62 8 Q66 2 76 2 L164 2 Q174 2 180 8 L206 42Z" />
        <rect className="car-body" x="0" y="40" width="240" height="40" rx="14" />
        <path className="car-glass" d="M52 38 L70 12 H112 V38Z" />
        <path className="car-glass" d="M120 38 V12 H162 L190 38Z" />
        <g clipPath="url(#hs-win-a)">
          <g transform="translate(73 4) scale(0.34)"><PersonBody look={LOOKS[0]!} /></g>
        </g>
        <g clipPath="url(#hs-win-b)">
          <g transform="translate(118 4) scale(0.34)"><PersonBody look={LOOKS[1]!} /></g>
          <g transform="translate(140 4) scale(0.34)"><PersonBody look={LOOKS[4]!} /></g>
        </g>
        <rect className="car-stripe" x="10" y="58" width="220" height="4" rx="2" />
        <rect x="2" y="50" width="10" height="9" rx="3" fill="#ffd166" />
        <rect x="228" y="50" width="10" height="9" rx="3" fill="#ff5d5d" />
        <g className="wheel"><circle cx="62" cy="80" r="17" fill="#1b2438" /><circle cx="62" cy="80" r="7" fill="#c9d3ea" /><path d="M62 66 V94 M48 80 H76" stroke="#8d9ab8" strokeWidth="2.5" /></g>
        <g className="wheel"><circle cx="182" cy="80" r="17" fill="#1b2438" /><circle cx="182" cy="80" r="7" fill="#c9d3ea" /><path d="M182 66 V94 M168 80 H196" stroke="#8d9ab8" strokeWidth="2.5" /></g>
      </g>
      </g>
    </svg>
  );
}
