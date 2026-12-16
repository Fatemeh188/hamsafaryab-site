import Link from "next/link";

/** مسیرهای پرطرفدار دانشجویی؛ هر کارت تصویرسازی تزئینی دارد و به جستجوی همان مسیر می‌رود (بدون داده‌ی کاربر). */
type Motif = "dome" | "shrine" | "cypress" | "hills" | "forest" | "dunes";
const ROUTES: Array<{ from: string; to: string; motif: Motif; tone: number }> = [
  { from: "تهران", to: "اصفهان", motif: "dome", tone: 0 },
  { from: "تهران", to: "مشهد", motif: "shrine", tone: 1 },
  { from: "تهران", to: "شیراز", motif: "cypress", tone: 2 },
  { from: "تهران", to: "تبریز", motif: "hills", tone: 3 },
  { from: "تهران", to: "رشت", motif: "forest", tone: 4 },
  { from: "تهران", to: "یزد", motif: "dunes", tone: 5 },
];

function Art({ motif }: { motif: Motif }) {
  switch (motif) {
    case "dome":
      return (
        <>
          <rect x="30" y="80" width="12" height="40" fill="#2d6f9e" />
          <rect x="198" y="80" width="12" height="40" fill="#2d6f9e" />
          <path d="M70 120 V86 Q70 46 120 40 Q170 46 170 86 V120 Z" fill="#3fa7c9" />
          <path d="M96 120 V94 Q96 76 120 74 Q144 76 144 94 V120 Z" fill="#1f5f8b" />
          <rect x="118" y="26" width="4" height="16" fill="#e7c15a" />
        </>
      );
    case "shrine":
      return (
        <>
          <rect x="196" y="56" width="10" height="64" fill="#b98a2f" />
          <path d="M60 120 V90 Q60 54 112 48 Q164 54 164 90 V120 Z" fill="#e0b24a" />
          <path d="M88 120 V100 Q88 86 112 84 Q136 86 136 100 V120 Z" fill="#8a5d1c" />
          <rect x="110" y="32" width="4" height="18" fill="#8a5d1c" />
        </>
      );
    case "cypress":
      return (
        <>
          <path d="M44 120 Q30 70 44 30 Q58 70 44 120 Z" fill="#2f7a4d" />
          <path d="M196 120 Q182 80 196 44 Q210 80 196 120 Z" fill="#3a8f5c" />
          <path d="M80 120 V82 Q80 56 120 56 Q160 56 160 82 V120 Z" fill="#f2d9b0" />
          <path d="M100 120 V92 Q100 78 120 78 Q140 78 140 92 V120 Z" fill="#7d5a3b" />
        </>
      );
    case "hills":
      return (
        <>
          <circle cx="40" cy="38" r="14" fill="#ffe08a" />
          <path d="M0 120 L50 64 L90 100 L140 50 L240 120 Z" fill="#8f7fb8" />
          <path d="M0 120 L70 84 L130 112 L180 80 L240 120 Z" fill="#6f5f9c" />
        </>
      );
    case "forest":
      return (
        <>
          <path d="M0 110 Q60 70 120 96 T240 88 V120 H0 Z" fill="#4fae6f" />
          <path d="M0 120 Q80 92 150 108 T240 104 V120 Z" fill="#2f8f55" />
          {[34, 88, 170, 206].map((x) => (
            <g key={x} transform={`translate(${x} 58)`}>
              <path d="M0 40 L12 8 L24 40 Z" fill="#1f6f3f" />
              <path d="M2 26 L12 0 L22 26 Z" fill="#2a8a4f" />
            </g>
          ))}
        </>
      );
    case "dunes":
      return (
        <>
          <circle cx="40" cy="34" r="14" fill="#fff0b3" />
          <path d="M0 104 Q60 70 130 100 T240 92 V120 H0 Z" fill="#e6b872" />
          <path d="M0 120 Q90 96 170 112 T240 108 V120 Z" fill="#cf9a52" />
          <rect x="150" y="52" width="16" height="50" fill="#b87a3f" />
          <path d="M146 52 H170 L158 40 Z" fill="#9a6230" />
        </>
      );
  }
}

export function PopularRoutes() {
  return (
    <section className="section" aria-labelledby="popular-title">
      <div className="section-head">
        <h2 id="popular-title">مسیرهای پرطرفدار</h2>
      </div>
      <div className="popular-grid">
        {ROUTES.map((r) => (
          <Link
            key={r.to}
            className="route-tile"
            data-tone={r.tone}
            href={`/search?${new URLSearchParams({ origin: r.from, destination: r.to }).toString()}`}
            aria-label={`جستجوی سفر از ${r.from} به ${r.to}`}
          >
            <svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
              <Art motif={r.motif} />
            </svg>
            <span className="route-tile-label">
              {r.from} <span aria-hidden="true">←</span> {r.to}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
