/**
 * شخصیت‌های کارتونی اصلی (طراحی اختصاصی، نه شبیه فرد یا شخصیت واقعی/شناخته‌شده).
 * فقط SVG تزئینی؛ بدون متن، بدون درخواست بیرونی.
 */
export type PersonStyle = "short" | "long" | "bun" | "scarf" | "curly" | "cap";
export interface PersonLook {
  skin: string;
  hair: string;
  top: string;
  style: PersonStyle;
}

export const LOOKS: readonly PersonLook[] = [
  { skin: "#f1c8a0", hair: "#2b2118", top: "#2f66d6", style: "short" },
  { skin: "#e0ac84", hair: "#1c1410", top: "#ff8a3d", style: "long" },
  { skin: "#c98f66", hair: "#15100d", top: "#17a37a", style: "curly" },
  { skin: "#f4d2b0", hair: "#6b3f22", top: "#8a5cf0", style: "bun" },
  { skin: "#d9a07a", hair: "#2b2118", top: "#e0526b", style: "scarf" },
  { skin: "#b87a55", hair: "#0f0b09", top: "#0d2b6e", style: "cap" },
];

const TOP_HAIR = "M30 40 C30 22 42 17 52 17 C64 17 71 26 70 40 C64 32 56 30 48 31 C40 32 34 35 30 40Z";

/** بدنه‌ی شخصیت در فضای ۱۰۰×۱۰۰ (برای قراردادن داخل <g transform>) */
export function PersonBody({ look }: { look: PersonLook }) {
  const { skin, hair, top, style } = look;
  return (
    <g>
      {style === "long" ? <path d="M27 44 C24 72 30 78 35 78 L65 78 C70 78 76 72 73 44Z" fill={hair} /> : null}
      {style === "scarf" ? <path d="M26 50 C22 24 38 14 50 14 C62 14 78 24 74 50 C73 66 66 74 50 75 C34 74 27 66 26 50Z" fill={top} /> : null}
      <path d="M12 100 C12 79 28 70 50 70 C72 70 88 79 88 100Z" fill={style === "scarf" ? top : top} />
      <rect x="44" y="58" width="12" height="16" rx="5" fill={skin} />
      {style === "scarf" ? <ellipse cx="50" cy="46" rx="15" ry="18" fill={skin} /> : <ellipse cx="50" cy="44" rx="19" ry="21" fill={skin} />}
      {style === "short" || style === "long" || style === "bun" ? <path d={TOP_HAIR} fill={hair} /> : null}
      {style === "bun" ? <circle cx="50" cy="14" r="8" fill={hair} /> : null}
      {style === "curly" ? (
        <g fill={hair}>
          <circle cx="33" cy="33" r="9" />
          <circle cx="45" cy="24" r="10" />
          <circle cx="58" cy="24" r="10" />
          <circle cx="68" cy="33" r="9" />
        </g>
      ) : null}
      {style === "cap" ? (
        <g>
          <path d={TOP_HAIR} fill={hair} />
          <path d="M29 36 C30 18 70 18 71 36Z" fill={top} />
          <path d="M60 34 H80 Q80 39 71 39 H60Z" fill={top} />
        </g>
      ) : null}
      <circle cx="43" cy="46" r="2.1" fill="#1f2430" />
      <circle cx="57" cy="46" r="2.1" fill="#1f2430" />
      <circle cx="38" cy="53" r="3.2" fill="#ff8f80" opacity="0.35" />
      <circle cx="62" cy="53" r="3.2" fill="#ff8f80" opacity="0.35" />
      <path d="M44 55 Q50 61 56 55" stroke="#8a4b3a" strokeWidth="2" fill="none" strokeLinecap="round" />
    </g>
  );
}

export function Person({ look = LOOKS[0]!, size = 64, className }: { look?: PersonLook; size?: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false">
      <PersonBody look={look} />
    </svg>
  );
}
