import { LOOKS, PersonBody } from "./Person";

/** تصویرسازی‌های کوچک «چطور کار می‌کند؟» و بنر راننده؛ همگی تزئینی (aria-hidden) */
const W = 160;
const H = 110;

function Frame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <svg className={`step-art ${className ?? ""}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="step-art-clip">
          <rect x="0" y="0" width={W} height={H} rx="22" />
        </clipPath>
      </defs>
      <g clipPath="url(#step-art-clip)">
        <rect className="art-bg" x="0" y="0" width={W} height={H} />
        {children}
      </g>
    </svg>
  );
}

export function SearchArt() {
  return (
    <Frame>
      <rect className="art-card" x="18" y="20" width="124" height="70" rx="12" />
      <path className="art-route" d="M38 70 C58 28, 98 28, 122 60" />
      <circle className="art-pin-a" cx="38" cy="70" r="6" />
      <circle className="art-pin-b" cx="126" cy="38" r="8" />
      <path className="art-pin-b" d="M120 43 L132 43 L126 55Z" />
      <g className="anim-float">
        <circle className="art-lens" cx="86" cy="62" r="15" />
        <path className="art-lens-h" d="M97 73 L112 88" />
      </g>
    </Frame>
  );
}

export function RequestArt() {
  return (
    <Frame>
      <rect className="art-card" x="22" y="42" width="72" height="46" rx="10" />
      <rect className="art-line" x="32" y="54" width="40" height="6" rx="3" />
      <rect className="art-line" x="32" y="68" width="28" height="6" rx="3" />
      <g className="anim-fly">
        <path className="art-plane" d="M92 30 L140 16 L112 52 L106 38 Z" />
        <path className="art-plane-fold" d="M106 38 L140 16 L110 42Z" />
      </g>
      <circle className="art-dot" cx="36" cy="26" r="3" />
      <circle className="art-dot" cx="50" cy="20" r="2" />
    </Frame>
  );
}

export function ChatArt() {
  return (
    <Frame>
      <g transform="translate(10 40) scale(0.5)"><PersonBody look={LOOKS[3]!} /></g>
      <g transform="translate(100 40) scale(0.5)"><PersonBody look={LOOKS[0]!} /></g>
      <g className="anim-float">
        <rect className="bubble-a" x="22" y="8" width="58" height="24" rx="12" />
        <circle className="bubble-dot" cx="40" cy="20" r="2.6" />
        <circle className="bubble-dot" cx="51" cy="20" r="2.6" />
        <circle className="bubble-dot" cx="62" cy="20" r="2.6" />
      </g>
      <rect className="bubble-b" x="92" y="26" width="48" height="20" rx="10" />
    </Frame>
  );
}

export function TravelArt() {
  return (
    <Frame>
      <circle className="art-sun" cx="124" cy="30" r="14" />
      <path className="art-hill" d="M0 78 C30 60 60 82 90 70 C110 62 135 78 160 66 V110 H0Z" />
      <rect className="art-road" x="0" y="84" width="160" height="26" />
      <path className="art-dash" d="M0 97 H160" />
      <g transform="translate(40 52)"><g className="anim-bob">
        <rect className="art-car" x="0" y="16" width="80" height="22" rx="8" />
        <path className="art-car" d="M14 16 L24 2 H56 L68 16Z" />
        <path className="art-glass" d="M20 15 L27 5 H38 V15Z M42 15 V5 H55 L63 15Z" />
        <circle cx="20" cy="38" r="8" fill="#1b2438" />
        <circle cx="62" cy="38" r="8" fill="#1b2438" />
      </g>
      </g>
    </Frame>
  );
}

/** بنر «راننده‌ای؟»: ماشین بزرگ‌تر با دو دانشجو */
export function DriverArt() {
  return (
    <svg className="driver-art" viewBox="0 0 260 150" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="driver-art-clip">
          <rect x="0" y="0" width="260" height="150" rx="22" />
        </clipPath>
      </defs>
      <g clipPath="url(#driver-art-clip)">
      <rect className="art-sky" x="0" y="0" width="260" height="150" />
      <circle className="art-sun" cx="206" cy="38" r="22" />
      <path className="art-hill" d="M0 112 C50 84 100 116 150 100 C190 88 230 108 260 94 V150 H0Z" />
      <rect className="art-road" x="0" y="116" width="260" height="34" />
      <path className="art-dash" d="M0 134 H260" />
      <g transform="translate(24 40) scale(1.25)"><g className="anim-bob">
        <path className="art-car-top" d="M24 24 L40 4 H108 L130 24Z" />
        <path className="art-glass" d="M34 22 L46 8 H72 V22Z M78 22 V8 H104 L118 22Z" />
        <g transform="translate(46 8) scale(0.2)"><PersonBody look={LOOKS[2]!} /></g>
        <g transform="translate(82 8) scale(0.2)"><PersonBody look={LOOKS[3]!} /></g>
        <rect className="art-car" x="0" y="22" width="160" height="40" rx="14" />
        <circle cx="38" cy="62" r="13" fill="#1b2438" /><circle cx="38" cy="62" r="5" fill="#c9d3ea" />
        <circle cx="122" cy="62" r="13" fill="#1b2438" /><circle cx="122" cy="62" r="5" fill="#c9d3ea" />
      </g>
      </g>
      </g>
    </svg>
  );
}
