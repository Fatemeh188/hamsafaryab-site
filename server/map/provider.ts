import { IRAN_CENTER, MAP_KEY_RE, MAP_POLICY, isPlausibleIranPoint, mapConfigFromSource, type LatLng, type MapConfig } from "../../lib/map";
import type { Env } from "../../lib/env";
import { lookupPoint } from "../../lib/map/gazetteer";
import type { Container } from "../auth/context";

/** رابط ارائه‌دهنده‌ی نقشه. `geocode` هرگز نباید خطا پرتاب کند؛ ناموفق ⇒ null. */
export interface MapProvider {
  readonly name: "none" | "neshan";
  geocode(label: string): Promise<LatLng | null>;
}

export class NullMapProvider implements MapProvider {
  readonly name = "none" as const;
  async geocode(): Promise<LatLng | null> {
    return null;
  }
}

type FetchLike = (url: string, init: { headers: Record<string, string>; signal: AbortSignal; cache?: "no-store" }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

/**
 * نشان (Search API v1، هدر `Api-Key`). کلید «سروری» فقط اینجا استفاده می‌شود و هرگز به کلاینت نمی‌رود.
 * فرض شکل پاسخ: `items[0].location` با `x`=طول و `y`=عرض (یا `lng`/`lat`) — در مستندات به‌صورت دستی تأیید شود.
 * هر انحراف (وضعیت غیر ۲۰۰، JSON خراب، نقطه‌ی بیرون ایران، مهلت) ⇒ null ⇒ طرح ساده.
 */
export class NeshanMapProvider implements MapProvider {
  readonly name = "neshan" as const;
  constructor(
    private readonly key: string,
    private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike,
    private readonly timeoutMs: number = MAP_POLICY.geocodeTimeoutMs,
  ) {}

  async geocode(label: string): Promise<LatLng | null> {
    const term = normalizeLabel(label);
    if (!term || term.length > MAP_POLICY.maxLabelLength) return null;
    const url = new URL("https://api.neshan.org/v1/search");
    url.searchParams.set("term", term);
    url.searchParams.set("lat", String(IRAN_CENTER.lat));
    url.searchParams.set("lng", String(IRAN_CENTER.lng));
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(url.toString(), { headers: { "Api-Key": this.key, Accept: "application/json" }, signal: ctl.signal, cache: "no-store" });
      if (!res.ok) return null;
      const body = (await res.json().catch(() => null)) as { items?: Array<{ location?: Record<string, unknown> }> } | null;
      const loc = Array.isArray(body?.items) ? body!.items![0]?.location : undefined;
      if (!loc) return null;
      const p = { lat: Number(loc.y ?? loc.lat), lng: Number(loc.x ?? loc.lng) };
      return isPlausibleIranPoint(p) ? p : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** یکسان‌سازی برچسب (ی/ک عربی، نیم‌فاصله، فاصله‌ی اضافه) برای کلید کش و درخواست */
export function normalizeLabel(label: string): string {
  return label.normalize("NFKC").replace(/\u200c/g, " ").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/\s+/g, " ").trim();
}

/** کش درون‌حافظه با TTL (نتیجه‌ی منفی کوتاه‌تر) و سقف تعداد */
export class GeocodeCache {
  private readonly m = new Map<string, { at: number; value: LatLng | null }>();
  constructor(
    private readonly now: () => number = Date.now,
    private readonly max: number = MAP_POLICY.cacheMaxEntries,
  ) {}
  get(label: string): { hit: true; value: LatLng | null } | { hit: false } {
    const k = normalizeLabel(label);
    const e = this.m.get(k);
    if (!e) return { hit: false };
    const ttl = e.value ? MAP_POLICY.cacheTtlMs : MAP_POLICY.negativeTtlMs;
    if (this.now() - e.at > ttl) {
      this.m.delete(k);
      return { hit: false };
    }
    return { hit: true, value: e.value };
  }
  set(label: string, value: LatLng | null): void {
    const k = normalizeLabel(label);
    this.m.delete(k);
    this.m.set(k, { at: this.now(), value });
    while (this.m.size > this.max) this.m.delete(this.m.keys().next().value as string);
  }
  get size(): number {
    return this.m.size;
  }
}

let override: MapProvider | null | undefined;
let providerCache: { key: string; p: MapProvider } | null = null;
let cache = new GeocodeCache();

export function getMapProvider(env: Pick<Env, "mapProvider" | "neshanServerKey">): MapProvider {
  if (override !== undefined && override !== null) return override;
  const key = env.neshanServerKey?.trim() ?? "";
  if (env.mapProvider !== "neshan" || !MAP_KEY_RE.test(key)) return new NullMapProvider();
  if (providerCache?.key !== key) providerCache = { key, p: new NeshanMapProvider(key) };
  return providerCache.p;
}

export const mapConfigFromEnv = (env: Pick<Env, "mapProvider" | "neshanWebKey">): MapConfig => mapConfigFromSource({ MAP_PROVIDER: env.mapProvider, NESHAN_WEB_KEY: env.neshanWebKey });

export interface RoutePoints {
  origin: LatLng | null;
  dest: LatLng | null;
}

/**
 * مختصات مبدأ و مقصد از روی برچسب متنی (که خودش عمومی است). هرگز `pickupDetails`/یادداشت/نام کسی را نمی‌فرستد.
 * سقف ساعتی کل (محافظ هزینه) و کش؛ هر خطا ⇒ null. فقط وقتی ارائه‌دهنده‌ی واقعی تنظیم شده باشد فراخوانی بیرونی دارد.
 */
export async function resolveRoutePoints(c: Pick<Container, "env" | "limiter">, originLabel: string, destLabel: string): Promise<RoutePoints> {
  if (c.env.mapProvider === "osm") return { origin: lookupPoint(originLabel), dest: lookupPoint(destLabel) }; // بدون تماس بیرونی
  const provider = getMapProvider(c.env);
  if (provider.name === "none") return { origin: null, dest: null };
  const one = async (label: string): Promise<LatLng | null> => {
    const hit = cache.get(label);
    if (hit.hit) return hit.value;
    try {
      if (!(await c.limiter.hit("map:geocode:global", MAP_POLICY.geocodePerHour, 3600)).allowed) return null; // سهمیه تمام: کش نمی‌کنیم
      const v = await provider.geocode(label);
      cache.set(label, v);
      return v;
    } catch {
      return null;
    }
  };
  const [origin, dest] = await Promise.all([one(originLabel), one(destLabel)]);
  return { origin, dest };
}

/** فقط برای تست */
export function setMapProviderForTests(p: MapProvider | null | undefined, c?: GeocodeCache): void {
  override = p;
  providerCache = null;
  cache = c ?? new GeocodeCache();
}
