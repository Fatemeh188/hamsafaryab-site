import type { LatLng, MapConfig } from "../../lib/map";
import { NeshanMapLoader } from "./NeshanMapLoader";
import { OsmMap } from "./OsmMap";

export const SCHEMATIC_NOTE = "این یک طرح ساده‌ی مسیر است. با اتصال سرویس نقشه، مسیر روی نقشه نمایش داده می‌شود.";
export const NOT_FOUND_NOTE = "موقعیت این مبدأ یا مقصد روی نقشه پیدا نشد؛ طرح ساده‌ی مسیر نمایش داده شده است.";

/**
 * نمایش مسیر. «طرح ساده» همیشه هست (جایگزین متنی/بدون وابستگی)؛ نقشه‌ی واقعی فقط وقتی
 * پیکربندی کامل است و مختصات هر دو سر پیدا شده. Server Component؛ فقط کلید وب (عمومی) به کلاینت می‌رسد.
 */
export function RouteMap({ originLabel, destLabel, config, points, interactive = true }: { originLabel: string; destLabel: string; config: MapConfig; points?: { origin: LatLng | null; dest: LatLng | null } | null; interactive?: boolean }) {
  const live = interactive && config.mode === "neshan" && config.webKey;
  const both = points?.origin && points?.dest;
  return (
    <section className="card stack" aria-label="مسیر سفر">
      <div className="route-map-track">
        <span className="route-map-stop"><span className="route-map-dot" aria-hidden="true" />{originLabel}</span>
        <span className="route-map-line" aria-hidden="true" />
        <span className="route-map-stop"><span className="route-map-pin" aria-hidden="true" />{destLabel}</span>
      </div>
      {interactive && config.mode === "osm" ? (
        both ? <OsmMap origin={points!.origin!} dest={points!.dest!} originLabel={originLabel} destLabel={destLabel} /> : <p className="muted">{NOT_FOUND_NOTE}</p>
      ) : live && both ? (
        <NeshanMapLoader webKey={config.webKey!} origin={points!.origin!} dest={points!.dest!} originLabel={originLabel} destLabel={destLabel} />
      ) : live ? (
        <p className="muted">{NOT_FOUND_NOTE}</p>
      ) : interactive ? (
        <p className="muted">{SCHEMATIC_NOTE}</p>
      ) : null}
    </section>
  );
}
