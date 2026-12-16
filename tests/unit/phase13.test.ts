import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { makeKit } from "../helpers/container";
import { EnvError, validateEnv } from "../../lib/env";
import { buildCsp } from "../../lib/security/csp";
import { IRAN_CENTER, MAP_KEY_RE, MAP_POLICY, NESHAN_SDK, isPlausibleIranPoint, mapConfigFromSource, type LatLng } from "../../lib/map";
import { __resetSdkStateForTests, loadNeshanSdk, type DocLike } from "../../lib/map/sdk";
import { GeocodeCache, NeshanMapProvider, NullMapProvider, getMapProvider, mapConfigFromEnv, normalizeLabel, resolveRoutePoints, setMapProviderForTests, type MapProvider } from "../../server/map/provider";

const ROOT = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(ROOT, p), "utf8");
const KEY = "web-key-1234567";
const SKEY = "server-key-98765";

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(join(ROOT, dir))) {
    if (f === "node_modules" || f === ".next") continue;
    const rel = `${dir}/${f}`;
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out);
    else if (/\.(ts|tsx)$/.test(f)) out.push(rel);
  }
  return out;
}

// ---------------- پیکربندی ----------------
test("پیکربندی نقشه: نقشه‌ی واقعی فقط با neshan + کلید وب معتبر؛ هر چیز دیگر ⇒ طرح ساده", () => {
  const ok = mapConfigFromSource({ MAP_PROVIDER: "neshan", NESHAN_WEB_KEY: KEY });
  assert.deepEqual(ok, { mode: "neshan", webKey: KEY });
  assert.deepEqual(mapConfigFromSource({ MAP_PROVIDER: "neshan", NESHAN_WEB_KEY: `  ${KEY} ` }), { mode: "neshan", webKey: KEY });
  const off = { mode: "schematic", webKey: null };
  for (const src of [
    {},
    { MAP_PROVIDER: "none", NESHAN_WEB_KEY: KEY },
    { MAP_PROVIDER: "neshan" },
    { MAP_PROVIDER: "neshan", NESHAN_WEB_KEY: "" },
    { MAP_PROVIDER: "neshan", NESHAN_WEB_KEY: "short" },
    { MAP_PROVIDER: "neshan", NESHAN_WEB_KEY: "bad key with spaces!" },
    { MAP_PROVIDER: "neshan", NESHAN_WEB_KEY: "x".repeat(201) },
    { MAP_PROVIDER: "mapbox", NESHAN_WEB_KEY: KEY },
    { NESHAN_WEB_KEY: KEY },
  ]) assert.deepEqual(mapConfigFromSource(src), off, JSON.stringify(src));
  assert.ok(MAP_KEY_RE.test(KEY) && !MAP_KEY_RE.test("a b c d e f g h"));
});

test("Env: پیش‌فرض none؛ کلیدها trim می‌شوند؛ مقدار نامعتبر ⇒ خطا با نام متغیر و بدون درز مقدار", () => {
  const base = { APP_ENV: "test", APP_URL: "http://localhost:3000" };
  const d = validateEnv(base);
  assert.equal(d.mapProvider, "none");
  assert.equal(d.neshanWebKey, undefined);
  assert.equal(d.neshanServerKey, undefined);
  const e = validateEnv({ ...base, MAP_PROVIDER: "neshan", NESHAN_WEB_KEY: ` ${KEY} `, NESHAN_SERVER_KEY: SKEY });
  assert.equal(e.mapProvider, "neshan");
  assert.equal(e.neshanWebKey, KEY);
  assert.equal(e.neshanServerKey, SKEY);
  assert.deepEqual(mapConfigFromEnv(e), { mode: "neshan", webKey: KEY });
  assert.equal(validateEnv({ ...base, MAP_PROVIDER: "neshan", NESHAN_WEB_KEY: "   " }).neshanWebKey, undefined, "خالی ⇒ نبود");
  assert.deepEqual(mapConfigFromEnv(validateEnv({ ...base, MAP_PROVIDER: "neshan" })), { mode: "schematic", webKey: null }, "نشان بدون کلید ⇒ طرح ساده، بدون خطا");

  for (const [bad, name, leak] of [
    [{ MAP_PROVIDER: "bogus-provider" }, "MAP_PROVIDER", "bogus-provider"],
    [{ NESHAN_WEB_KEY: "bad key!!" }, "NESHAN_WEB_KEY", "bad key"],
    [{ NESHAN_SERVER_KEY: "x" }, "NESHAN_SERVER_KEY", `"x"`],
  ] as const) {
    try {
      validateEnv({ ...base, ...bad });
      assert.fail("باید خطا بدهد");
    } catch (err) {
      assert.ok(err instanceof EnvError);
      assert.ok((err as EnvError).message.includes(name), name);
      assert.ok(!(err as EnvError).message.includes(leak), `مقدار نباید در پیام باشد: ${leak}`);
    }
  }
});

test("CSP: بدون نقشه دست‌نخورده؛ با نقشه فقط سه افزوده (style/connect/worker) و script-src بدون تغییر", () => {
  const n = "abc123";
  for (const dev of [false, true]) {
    assert.equal(buildCsp(n, dev), buildCsp(n, dev, {}));
    assert.equal(buildCsp(n, dev), buildCsp(n, dev, { map: false }));
    assert.ok(!buildCsp(n, dev).includes("neshan"), "بدون نقشه هیچ اثری از نشان نیست");
  }
  const off = buildCsp(n, false);
  assert.ok(!off.includes("neshan"), "بدون نقشه هیچ میزبان نشانی نیست");
  assert.ok(!/worker-src[^;]*blob:/.test(off));
  const on = buildCsp(n, false, { map: true });
  const dir = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(name + " "))!;
  assert.ok(dir(on, "style-src").includes("https://static.neshan.org"));
  assert.ok(dir(on, "connect-src").includes("https://*.neshan.org"));
  assert.ok(dir(on, "worker-src").includes("blob:"));
  assert.equal(dir(on, "script-src"), dir(off, "script-src"), "script-src تغییر نکند (strict-dynamic)");
  assert.ok(!on.includes("static.neshan.org/") && !/script-src[^;]*neshan/.test(on));
  for (const d of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "upgrade-insecure-requests"]) assert.ok(on.includes(d), d);
  // فقط همان سه دستور فرق دارند
  const diff = off.split("; ").filter((d, i) => d !== on.split("; ")[i]).map((d) => d.split(" ")[0]);
  assert.deepEqual(diff.sort(), ["connect-src", "style-src", "worker-src"]);
  assert.match(src("proxy.ts"), /buildCsp\(nonce, isDev, \{ map: mapConfigFromSource\(\{ MAP_PROVIDER: process\.env\.MAP_PROVIDER, NESHAN_WEB_KEY: process\.env\.NESHAN_WEB_KEY \}\)\.mode === "neshan" \}\)/);
});

// ---------------- ارائه‌دهنده ----------------
type FetchArgs = { url: string; headers: Record<string, string>; signal: AbortSignal };
function fakeFetch(handler: (a: FetchArgs) => Promise<{ ok: boolean; json(): Promise<unknown> }>) {
  const calls: FetchArgs[] = [];
  const fn = async (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => {
    const a = { url, headers: init.headers, signal: init.signal };
    calls.push(a);
    return handler(a);
  };
  return { fn, calls };
}
const okJson = (body: unknown) => async () => ({ ok: true, json: async () => body });

test("NeshanMapProvider: درخواست درست (Api-Key در هدر، نه URL) و پارس پاسخ", async () => {
  const f = fakeFetch(okJson({ count: 1, items: [{ title: "دانشگاه سمنان", location: { x: 53.4, y: 35.6 } }] }));
  const p = new NeshanMapProvider(SKEY, f.fn);
  assert.deepEqual(await p.geocode("دانشگاه سمنان"), { lat: 35.6, lng: 53.4 });
  const u = new URL(f.calls[0]!.url);
  assert.equal(u.origin + u.pathname, "https://api.neshan.org/v1/search");
  assert.equal(u.searchParams.get("term"), "دانشگاه سمنان");
  assert.equal(u.searchParams.get("lat"), String(IRAN_CENTER.lat));
  assert.equal(u.searchParams.get("lng"), String(IRAN_CENTER.lng));
  assert.equal(f.calls[0]!.headers["Api-Key"], SKEY);
  assert.ok(!f.calls[0]!.url.includes(SKEY), "کلید در URL نباید باشد");
  // شکل جایگزین lat/lng
  const p2 = new NeshanMapProvider(SKEY, fakeFetch(okJson({ items: [{ location: { lat: 35.7, lng: 51.4 } }] })).fn);
  assert.deepEqual(await p2.geocode("تهران"), { lat: 35.7, lng: 51.4 });
});

test("NeshanMapProvider: هر انحراف ⇒ null (هرگز خطا یا نقطه‌ی بد)", async () => {
  const cases: Array<[string, () => Promise<{ ok: boolean; json(): Promise<unknown> }>]> = [
    ["غیر ۲۰۰", async () => ({ ok: false, json: async () => ({}) })],
    ["JSON خراب", async () => ({ ok: true, json: async () => Promise.reject(new Error("bad json")) })],
    ["بدنه‌ی null", okJson(null)],
    ["items خالی", okJson({ items: [] })],
    ["items غیرآرایه", okJson({ items: "x" })],
    ["بدون location", okJson({ items: [{ title: "x" }] })],
    ["صفر و صفر", okJson({ items: [{ location: { x: 0, y: 0 } }] })],
    ["خارج از ایران", okJson({ items: [{ location: { x: -0.12, y: 51.5 } }] })],
    ["x/y جابه‌جا", okJson({ items: [{ location: { x: 35.6, y: 53.4 } }] })],
    ["NaN", okJson({ items: [{ location: { x: "abc", y: "def" } }] })],
    ["خطای شبکه", async () => Promise.reject(new Error("network"))],
  ];
  for (const [name, h] of cases) assert.equal(await new NeshanMapProvider(SKEY, fakeFetch(h).fn).geocode("دانشگاه"), null, name);
  // مهلت: fetch آویزان ولی به abort پاسخ می‌دهد
  const hang = fakeFetch((a) => new Promise((_, rej) => a.signal.addEventListener("abort", () => rej(new Error("aborted")))));
  const t0 = Date.now();
  assert.equal(await new NeshanMapProvider(SKEY, hang.fn, 30).geocode("دانشگاه"), null);
  assert.ok(Date.now() - t0 < 1000, "باید با مهلت قطع شود");
  // ورودی بد: اصلاً فراخوانی بیرونی نمی‌شود
  const f = fakeFetch(okJson({ items: [{ location: { x: 53, y: 35 } }] }));
  const p = new NeshanMapProvider(SKEY, f.fn);
  for (const bad of ["", "   ", "x".repeat(MAP_POLICY.maxLabelLength + 1)]) assert.equal(await p.geocode(bad), null);
  assert.equal(f.calls.length, 0);
  assert.equal(await new NullMapProvider().geocode(), null);
});

test("کش geocode: TTL مثبت ۷ روز، منفی ۱ ساعت، سقف تعداد، یکسان‌سازی برچسب", () => {
  let now = 1_000_000;
  const c = new GeocodeCache(() => now, 3);
  const pt: LatLng = { lat: 35, lng: 53 };
  c.set("دانشگاه سمنان", pt);
  assert.deepEqual(c.get("دانشگاه سمنان"), { hit: true, value: pt });
  assert.deepEqual(c.get("دانشگاه  سمنان "), { hit: true, value: pt }, "فاصله‌ی اضافه");
  assert.deepEqual(c.get("دانشگاه\u200cسمنان"), { hit: true, value: pt }, "نیم‌فاصله ≡ فاصله");
  assert.equal(normalizeLabel("علي كاظمي"), "علی کاظمی");
  c.set("جای نامعلوم", null);
  assert.deepEqual(c.get("جای نامعلوم"), { hit: true, value: null });
  now += MAP_POLICY.negativeTtlMs + 1;
  assert.deepEqual(c.get("جای نامعلوم"), { hit: false }, "منفی زود منقضی می‌شود");
  assert.equal(c.get("دانشگاه سمنان").hit, true, "مثبت هنوز معتبر است");
  now += MAP_POLICY.cacheTtlMs;
  assert.deepEqual(c.get("دانشگاه سمنان"), { hit: false });
  for (const l of ["الف", "ب", "پ", "ت"]) c.set(l, pt);
  assert.equal(c.size, 3, "سقف تعداد");
  assert.equal(c.get("الف").hit, false, "قدیمی‌ترین بیرون می‌رود");
  assert.equal(c.get("ت").hit, true);
});

test("getMapProvider: فقط neshan با کلید سروری معتبر ارائه‌دهنده‌ی واقعی است", () => {
  setMapProviderForTests(undefined);
  const env = (o: Record<string, unknown>) => o as never;
  assert.equal(getMapProvider(env({ mapProvider: "none", neshanServerKey: SKEY })).name, "none");
  assert.equal(getMapProvider(env({ mapProvider: "neshan" })).name, "none");
  assert.equal(getMapProvider(env({ mapProvider: "neshan", neshanServerKey: "bad key!" })).name, "none");
  const a = getMapProvider(env({ mapProvider: "neshan", neshanServerKey: SKEY }));
  assert.equal(a.name, "neshan");
  assert.equal(getMapProvider(env({ mapProvider: "neshan", neshanServerKey: SKEY })), a, "singleton به‌ازای کلید");
});

test("resolveRoutePoints: فقط برچسب‌ها فرستاده می‌شود؛ کش، سقف ساعتی، خطا و none", async () => {
  const kit = makeKit();
  const calls: string[] = [];
  const prov: MapProvider = {
    name: "neshan",
    async geocode(label) {
      calls.push(label);
      if (label === "جای نامعلوم") return null;
      if (label === "خراب") throw new Error("boom");
      return { lat: 35.6, lng: 53.4 };
    },
  };
  const ctx = (limiter = kit.c.limiter) => ({ env: { ...kit.c.env, mapProvider: "neshan" as const, neshanServerKey: SKEY }, limiter });
  setMapProviderForTests(prov);

  const r1 = await resolveRoutePoints(ctx(), "دانشگاه سمنان", "میدان آزادی");
  assert.deepEqual(r1, { origin: { lat: 35.6, lng: 53.4 }, dest: { lat: 35.6, lng: 53.4 } });
  assert.deepEqual([...calls].sort(), ["دانشگاه سمنان", "میدان آزادی"], "فقط دو برچسب عمومی، نه چیز دیگر");
  await resolveRoutePoints(ctx(), "دانشگاه سمنان", "میدان آزادی");
  assert.equal(calls.length, 2, "دفعه‌ی دوم از کش");

  assert.deepEqual(await resolveRoutePoints(ctx(), "جای نامعلوم", "میدان آزادی"), { origin: null, dest: { lat: 35.6, lng: 53.4 } });
  const n = calls.length;
  await resolveRoutePoints(ctx(), "جای نامعلوم", "میدان آزادی");
  assert.equal(calls.length, n, "نتیجه‌ی منفی هم کش می‌شود");
  assert.deepEqual(await resolveRoutePoints(ctx(), "خراب", "میدان آزادی"), { origin: null, dest: { lat: 35.6, lng: 53.4 } }, "خطای ارائه‌دهنده پرتاب نمی‌شود");

  // سقف ساعتی: رد ⇒ null، بدون فراخوانی و بدون کش
  const denied = { hit: async () => ({ allowed: false, retryAfterSec: 60 }) } as never;
  const before = calls.length;
  assert.deepEqual(await resolveRoutePoints(ctx(denied), "برچسب تازه‌ی یک", "برچسب تازه‌ی دو"), { origin: null, dest: null });
  assert.equal(calls.length, before);
  assert.deepEqual(await resolveRoutePoints(ctx(), "برچسب تازه‌ی یک", "برچسب تازه‌ی دو"), { origin: { lat: 35.6, lng: 53.4 }, dest: { lat: 35.6, lng: 53.4 } }, "رد شدن کش نشد");

  // none: هیچ فراخوانی
  setMapProviderForTests(undefined);
  const spy: string[] = [];
  const none = await resolveRoutePoints({ env: { ...kit.c.env, mapProvider: "none" as const, neshanServerKey: undefined }, limiter: { hit: async () => (spy.push("hit"), { allowed: true, retryAfterSec: 0 }) } as never }, "الف", "ب");
  assert.deepEqual(none, { origin: null, dest: null });
  assert.deepEqual(spy, [], "حتی محدودساز هم صدا زده نمی‌شود");
  setMapProviderForTests(undefined);
});

test("isPlausibleIranPoint: مرزها و ورودی‌های بد", () => {
  assert.ok(isPlausibleIranPoint({ lat: 35.7, lng: 51.4 }));
  assert.ok(isPlausibleIranPoint({ lat: 24, lng: 43 }) && isPlausibleIranPoint({ lat: 40, lng: 64 }));
  for (const bad of [null, undefined, 3, "x", {}, { lat: 0, lng: 0 }, { lat: 51.4, lng: 35.7 }, { lat: NaN, lng: 51 }, { lat: Infinity, lng: 51 }, { lat: "35", lng: "51" }, { lat: 23.9, lng: 50 }, { lat: 35, lng: 64.1 }]) assert.equal(isPlausibleIranPoint(bad), false, JSON.stringify(bad));
});

// ---------------- بارگذار SDK (با DOM ساختگی) ----------------
interface FakeEl {
  tag: string;
  attrs: Record<string, string>;
  listeners: Record<string, () => void>;
  removed: boolean;
  setAttribute(k: string, v: string): void;
  addEventListener(t: string, cb: () => void): void;
  remove(): void;
}
function fakeDom() {
  const created: FakeEl[] = [];
  const appended: FakeEl[] = [];
  const doc = {
    createElement(tag: string): FakeEl {
      const e: FakeEl = { tag, attrs: {}, listeners: {}, removed: false, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, cb) { this.listeners[t] = cb; }, remove() { this.removed = true; } };
      created.push(e);
      return e;
    },
    head: { appendChild: (e: unknown) => appended.push(e as FakeEl) },
  };
  return { doc: doc as unknown as DocLike, created, appended };
}

test("loadNeshanSdk: بارگذاری یک‌باره با نسخه‌ی قفل‌شده، خطا/مهلت ⇒ پاک‌سازی و تلاش دوباره", async () => {
  __resetSdkStateForTests();
  const sdk = { Map: class {}, Marker: class {} } as never;
  // قبلاً بارگذاری شده
  const d0 = fakeDom();
  assert.equal(await loadNeshanSdk(d0.doc, { nmp_mapboxgl: sdk }), sdk);
  assert.equal(d0.created.length, 0);

  // موفقیت، و فراخوانی هم‌زمان دوم فقط یک تزریق
  const d1 = fakeDom();
  const win: { nmp_mapboxgl?: never } = {};
  const p1 = loadNeshanSdk(d1.doc, win);
  const p2 = loadNeshanSdk(d1.doc, win);
  assert.equal(p1, p2);
  assert.equal(d1.created.length, 2, "فقط یک جفت css+js");
  const [css, js] = d1.created as [FakeEl, FakeEl];
  assert.equal(css.attrs.href, NESHAN_SDK.css);
  assert.equal(js.attrs.src, NESHAN_SDK.js);
  assert.ok(NESHAN_SDK.css.startsWith("https://static.neshan.org/") && NESHAN_SDK.js.startsWith("https://static.neshan.org/"));
  assert.match(NESHAN_SDK.js, /mapboxgl\/v\d+\.\d+\.\d+\/neshan-sdk\/v\d+\.\d+\.\d+\//, "نسخه‌ی قفل‌شده، نه latest");
  assert.equal(d1.appended.length, 2);
  win.nmp_mapboxgl = sdk;
  js.listeners.load!();
  assert.equal(await p1, sdk);

  // خطای بارگذاری ⇒ reject + حذف عناصر + اجازه‌ی تلاش دوباره
  __resetSdkStateForTests();
  const d2 = fakeDom();
  const pe = loadNeshanSdk(d2.doc, {});
  d2.created[1]!.listeners.error!();
  await assert.rejects(pe, /load_error/);
  assert.ok(d2.created.every((e) => e.removed));
  const d3 = fakeDom();
  const pr = loadNeshanSdk(d3.doc, {});
  assert.equal(d3.created.length, 2, "پس از خطا دوباره تزریق می‌شود");
  d3.created[1]!.listeners.error!();
  await assert.rejects(pr);

  // load بدون global ⇒ sdk_missing
  __resetSdkStateForTests();
  const d4 = fakeDom();
  const pm = loadNeshanSdk(d4.doc, {});
  d4.created[1]!.listeners.load!();
  await assert.rejects(pm, /sdk_missing/);

  // مهلت
  __resetSdkStateForTests();
  const d5 = fakeDom();
  await assert.rejects(loadNeshanSdk(d5.doc, {}, 20), /timeout/);
  assert.ok(d5.created.every((e) => e.removed));
  __resetSdkStateForTests();
});

// ---------------- UI و جداسازی کلیدها ----------------
test("کلید سروری هرگز به کلاینت/صفحه‌ها نمی‌رسد؛ NEXT_PUBLIC برای نقشه نیست", () => {
  const files = [...walk("app"), ...walk("components"), ...walk("lib"), ...walk("server")];
  const mentions = files.filter((f) => /NESHAN_SERVER_KEY|neshanServerKey/.test(src(f)));
  assert.deepEqual(mentions.sort(), ["lib/env/index.ts", "server/map/provider.ts"], "فقط env و ارائه‌دهنده‌ی سروری");
  assert.ok(!files.some((f) => /NEXT_PUBLIC_NESHAN|NEXT_PUBLIC_MAP/.test(src(f))));
  // کامپوننت‌های نقشه فقط config (کلید وب) می‌گیرند
  for (const f of ["components/map/RouteMap.tsx", "components/map/NeshanMapLoader.tsx"]) assert.ok(!/server\//.test(src(f).replace(/\/\*[\s\S]*?\*\//g, "")), `${f}: import از server`);
});

test("NeshanMapLoader: بارگذاری فقط با کلیک، خطا ⇒ پیام و تلاش دوباره، هشدار حریم خصوصی", () => {
  const s = src("components/map/NeshanMapLoader.tsx");
  assert.match(s, /^"use client"/);
  assert.equal((s.match(/loadNeshanSdk\(/g) ?? []).length, 1, "فقط یک نقطه‌ی بارگذاری");
  const showAt = s.indexOf("async function show()");
  assert.ok(showAt > 0 && s.indexOf("loadNeshanSdk(") > showAt, "درون show (کلیک)، نه در useEffect/رندر");
  assert.ok(!/useEffect\([^)]*loadNeshanSdk/s.test(s));
  assert.match(s, /onClick=\{show\}/);
  assert.match(s, /catch \{[\s\S]*setState\("error"\)/);
  assert.match(s, /نقشه بارگذاری نشد/);
  assert.match(s, /نشانی IP/, "شفافیت درباره‌ی ارسال IP به سرویس بیرونی");
  assert.match(s, /map\.current\?\.remove\(\)/, "پاک‌سازی نقشه هنگام unmount");
  assert.match(s, /role="region"/);
  const sdk = src("lib/map/sdk.ts");
  assert.ok(!/^(const|let|var) .*= *(window|document)/m.test(sdk), "هنگام import به window/document دست نمی‌زند (SSR)");
});

test("RouteMap و صفحه‌ها: طرح ساده همیشه، نقشه فقط با پیکربندی کامل؛ صفحه‌ی اشتراک بدون درخواست بیرونی", () => {
  const rm = src("components/map/RouteMap.tsx");
  assert.ok(!/use client/.test(rm), "Server Component");
  assert.match(rm, /route-map-track/);
  assert.match(rm, /config\.mode === "neshan" && config\.webKey/);
  assert.match(rm, /SCHEMATIC_NOTE/);
  assert.match(rm, /NOT_FOUND_NOTE/);
  const ride = src("app/rides/[id]/page.tsx");
  const group = src("app/groups/[id]/page.tsx");
  for (const [name, s] of [["ride", ride], ["group", group]] as const) {
    assert.equal((s.match(/<RouteMap /g) ?? []).length, 1, `${name}: یک بار`);
    assert.equal((s.match(/import \{ RouteMap \}/g) ?? []).length, 1, `${name}: import تکراری نیست`);
    assert.match(s, /mapCfg\.mode !== "schematic" \? await resolveRoutePoints/, `${name}: فقط در حالت نقشه‌ی فعال`);
  }
  assert.ok(!/pickupDetails|notes/.test(/resolveRoutePoints\([^)]*\)/.exec(ride)![0]), "فقط برچسب عمومی");
  const share = src("app/s/[token]/page.tsx");
  assert.match(share, /interactive=\{false\}/);
  assert.match(share, /mode: "schematic"/);
  assert.ok(!/resolveRoutePoints|mapConfigFromEnv/.test(share), "صفحه‌ی اشتراک مختصات نمی‌گیرد و درخواست بیرونی نمی‌زند");
  const css = src("app/globals.css");
  for (const c of [".route-map-track", ".route-map-stop", ".route-map-line", ".route-map-dot", ".route-map-pin", ".route-map-canvas"]) assert.ok(css.includes(c), c);
  assert.match(src(".env.example"), /^MAP_PROVIDER=none$/m, "پیش‌فرض نمونه: none");
});
