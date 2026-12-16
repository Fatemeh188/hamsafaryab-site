import { NESHAN_SDK } from "./index";

/** سطح حداقلی API ی SDK که استفاده می‌کنیم (mapbox-gl v1) */
export interface NmpMap {
  remove(): void;
  fitBounds(bounds: [[number, number], [number, number]], options?: { padding?: number; maxZoom?: number; duration?: number }): void;
}
export interface NmpMapboxGl {
  Map: new (options: Record<string, unknown>) => NmpMap;
  Marker: new (options?: Record<string, unknown>) => { setLngLat(p: [number, number]): { addTo(m: NmpMap): unknown } };
}

interface Win {
  nmp_mapboxgl?: NmpMapboxGl;
}
interface Listenable {
  addEventListener(type: string, cb: () => void): void;
  remove?(): void;
}
interface El extends Listenable {
  setAttribute(k: string, v: string): void;
  [k: string]: unknown;
}
export interface DocLike {
  createElement(tag: string): El;
  head: { appendChild(e: unknown): unknown };
}

let pending: Promise<NmpMapboxGl> | null = null;

/**
 * بارگذاری تنبل و یک‌باره‌ی SDK نشان (فقط وقتی کاربر «نمایش نقشه» را می‌زند).
 * خطا یا مهلت ⇒ reject و پاک‌سازی عناصر تا تلاش دوباره ممکن باشد. بدون استفاده از window/document در زمان import.
 */
export function loadNeshanSdk(doc: DocLike = document as unknown as DocLike, win: Win = window as unknown as Win, timeoutMs = 10_000): Promise<NmpMapboxGl> {
  if (win.nmp_mapboxgl) return Promise.resolve(win.nmp_mapboxgl);
  if (pending) return pending;
  pending = new Promise<NmpMapboxGl>((resolve, reject) => {
    const css = doc.createElement("link");
    css.setAttribute("rel", "stylesheet");
    css.setAttribute("href", NESHAN_SDK.css);
    const js = doc.createElement("script");
    js.setAttribute("src", NESHAN_SDK.js);
    js.setAttribute("async", "true");
    let settled = false;
    const fail = (why: string) => {
      if (settled) return;
      settled = true;
      css.remove?.();
      js.remove?.();
      pending = null;
      reject(new Error(why));
    };
    const timer = setTimeout(() => fail("timeout"), timeoutMs);
    js.addEventListener("load", () => {
      if (settled) return;
      if (!win.nmp_mapboxgl) return fail("sdk_missing");
      settled = true;
      clearTimeout(timer);
      resolve(win.nmp_mapboxgl);
    });
    js.addEventListener("error", () => {
      clearTimeout(timer);
      fail("load_error");
    });
    css.addEventListener("error", () => {
      /* استایل بدون نقشه بی‌معناست ولی SDK ممکن است کار کند؛ شکست فقط با خطای اسکریپت یا مهلت */
    });
    doc.head.appendChild(css);
    doc.head.appendChild(js);
  });
  return pending;
}

/** فقط برای تست */
export function __resetSdkStateForTests(): void {
  pending = null;
}
