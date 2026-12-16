import type { LatLng } from "./index";

/** ریاضیات کاشی‌های «اسلیپی‌مپ» (EPSG:3857). خالص و بدون وابستگی. */
export const TILE_SIZE = 256;
export const OSM_TILE_URL = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
export const OSM_ATTRIBUTION = "© مشارکت‌کنندگان OpenStreetMap";

export const worldPx = (p: LatLng, z: number): { x: number; y: number } => {
  const s = TILE_SIZE * 2 ** z;
  const lat = Math.max(-85.0511, Math.min(85.0511, p.lat));
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * s, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s };
};

export interface OsmView {
  z: number;
  width: number;
  height: number;
  /** کاشی‌ها با جابه‌جایی پیکسلی نسبت به گوشه‌ی بالا-چپ کادر */
  tiles: Array<{ key: string; src: string; left: number; top: number }>;
  origin: { x: number; y: number };
  dest: { x: number; y: number };
}

/** بیشترین زوم که هر دو نقطه (با حاشیه) در کادر جا شوند؛ سقف ۱۲ تا مسیر کوتاه داخل شهر هم خوب دیده شود. */
export function fitView(a: LatLng, b: LatLng, width: number, height: number, pad = 48): OsmView {
  let z = 12;
  for (; z > 3; z--) {
    const pa = worldPx(a, z), pb = worldPx(b, z);
    if (Math.abs(pa.x - pb.x) <= width - 2 * pad && Math.abs(pa.y - pb.y) <= height - 2 * pad) break;
  }
  const pa = worldPx(a, z), pb = worldPx(b, z);
  const left = (pa.x + pb.x) / 2 - width / 2;
  const top = (pa.y + pb.y) / 2 - height / 2;
  const n = 2 ** z;
  const tiles: OsmView["tiles"] = [];
  for (let ty = Math.floor(top / TILE_SIZE); ty <= Math.floor((top + height) / TILE_SIZE); ty++) {
    for (let tx = Math.floor(left / TILE_SIZE); tx <= Math.floor((left + width) / TILE_SIZE); tx++) {
      if (ty < 0 || ty >= n) continue;
      const wx = ((tx % n) + n) % n;
      tiles.push({ key: `${z}/${tx}/${ty}`, src: OSM_TILE_URL(z, wx, ty), left: Math.round(tx * TILE_SIZE - left), top: Math.round(ty * TILE_SIZE - top) });
    }
  }
  return { z, width, height, tiles, origin: { x: pa.x - left, y: pa.y - top }, dest: { x: pb.x - left, y: pb.y - top } };
}
