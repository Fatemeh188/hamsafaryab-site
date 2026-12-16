import type { LatLng } from "../../lib/map";
import { OSM_ATTRIBUTION, fitView } from "../../lib/map/osm";

const W = 640, H = 320;

/** نقشه‌ی رایگان OpenStreetMap بدون هیچ کتابخانه و کلید: فقط تصویر کاشی‌ها + خط و دو نشانگر (SVG). Server Component. */
export function OsmMap({ origin, dest, originLabel, destLabel }: { origin: LatLng; dest: LatLng; originLabel: string; destLabel: string }) {
  const v = fitView(origin, dest, W, H);
  return (
    <figure className="osm-map" role="img" aria-label={`نقشه‌ی مسیر ${originLabel} به ${destLabel}`}>
      <div className="osm-frame" style={{ aspectRatio: `${W} / ${H}` }}>
        <div className="osm-stage" style={{ inlineSize: `${(W / W) * 100}%` }}>
          <svg viewBox={`0 0 ${W} ${H}`} className="osm-svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            {v.tiles.map((t) => (
              <image key={t.key} href={t.src} x={t.left} y={t.top} width={256} height={256} />
            ))}
            <line x1={v.origin.x} y1={v.origin.y} x2={v.dest.x} y2={v.dest.y} stroke="#1d4ed8" strokeWidth={4} strokeDasharray="10 7" strokeLinecap="round" />
            <circle cx={v.origin.x} cy={v.origin.y} r={9} fill="#0f2a5c" stroke="#fff" strokeWidth={3} />
            <circle cx={v.dest.x} cy={v.dest.y} r={9} fill="#c0392b" stroke="#fff" strokeWidth={3} />
          </svg>
        </div>
      </div>
      <figcaption className="muted osm-credit">
        {OSM_ATTRIBUTION} · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">مجوز</a> · مسیر خطی و تقریبی است.
      </figcaption>
    </figure>
  );
}
