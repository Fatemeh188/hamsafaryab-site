import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { IRAN_CITIES, findCity, matchesScope, rideScope } from "../../lib/geo/cities";
import { parseSearchParams } from "../../lib/validation/search";
import { searchPublicRides } from "../../server/rides/public";
import { getHomeHighlights } from "../../server/home/highlights";
import { makeTestContainer } from "./helpers-phase15";

const root = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(root, p), "utf8");

test("تشخیص شهر: نام شهر داخل متن آزاد، نیم‌فاصله/املای عربی، بدون تطبیق‌های اشتباه", () => {
  assert.equal(findCity("دانشگاه سمنان"), "سمنان");
  assert.equal(findCity("میدان آزادی، تهران"), "تهران");
  assert.equal(findCity("دانشگاه سمنان، تهران"), "تهران"); // آخرین شهر
  assert.equal(findCity("بندر عباس"), "بندرعباس");
  assert.equal(findCity("خرم آباد"), "خرم‌آباد");
  assert.equal(findCity("اصفهان"), "اصفهان");
  assert.equal(findCity("اصفهان"), "اصفهان"); // ی عربی
  assert.equal(findCity("قمصر"), null); // «قم» داخل کلمه‌ی دیگر نیست
  assert.equal(findCity("میدان آزادی"), null);
  assert.equal(findCity(""), null);
  assert.ok(IRAN_CITIES.length >= 60);
});

test("نوع سفر: هم‌شهر ⇒ داخل‌شهری؛ دو شهر ⇒ بین‌شهری؛ نامعلوم ⇒ unknown (حدس نمی‌زنیم)", () => {
  assert.equal(rideScope("دانشگاه سمنان", "اصفهان"), "intercity");
  assert.equal(rideScope("دانشگاه تهران", "میدان آزادی، تهران"), "intracity");
  assert.equal(rideScope("دانشگاه شیراز", "میدان ولیعصر، شیراز"), "intracity");
  assert.equal(rideScope("دانشگاه شریف", "اصفهان"), "unknown");
  assert.equal(rideScope("میدان آزادی", "میدان انقلاب"), "unknown");
  assert.equal(matchesScope("intracity", "city"), true);
  assert.equal(matchesScope("intercity", "city"), false);
  assert.equal(matchesScope("unknown", "intercity"), false);
  assert.equal(matchesScope("unknown", "all"), true);
});

test("پارامتر scope در جستجو: پیش‌فرض all؛ مقدار نامعتبر ⇒ خطای فیلد", () => {
  const ok = (q: string) => parseSearchParams(new URLSearchParams(q));
  const a = ok("");
  assert.ok(a.ok && a.value.scope === "all");
  const b = ok("scope=city");
  assert.ok(b.ok && b.value.scope === "city");
  const c = ok("scope=intercity");
  assert.ok(c.ok && c.value.scope === "intercity");
  const d = ok("scope=hack");
  assert.ok(!d.ok && d.fields.scope);
});

test("جستجو: شمارنده‌ی تب‌ها و فیلتر داخل‌شهری/بین‌شهری با داده‌ی واقعی", async () => {
  const { c, close } = await makeTestContainer([
    ["دانشگاه سمنان", "اصفهان"],
    ["دانشگاه سمنان", "تهران"],
    ["دانشگاه تهران", "میدان آزادی، تهران"],
    ["میدان آزادی", "میدان انقلاب"],
  ]);
  try {
    const all = await searchPublicRides(c, new URLSearchParams());
    assert.ok(all.ok);
    assert.deepEqual(all.counts, { all: 4, city: 1, intercity: 2 });
    assert.equal(all.total, 4);
    const inter = await searchPublicRides(c, new URLSearchParams("scope=intercity"));
    assert.ok(inter.ok && inter.total === 2 && inter.rides.every((r) => r.scope === "intercity"));
    const city = await searchPublicRides(c, new URLSearchParams("scope=city"));
    assert.ok(city.ok && city.total === 1 && city.rides[0]!.scope === "intracity");
    // ترکیب با فیلتر مبدأ: شمارنده‌ها هم بر اساس همان فیلتر
    const o = await searchPublicRides(c, new URLSearchParams("origin=سمنان"));
    assert.ok(o.ok && o.counts.all === 2 && o.counts.intercity === 2 && o.counts.city === 0);
    // صفحه‌بندی روی نتیجه‌ی فیلترشده
    const p2 = await searchPublicRides(c, new URLSearchParams("scope=intercity&limit=1&page=2"));
    assert.ok(p2.ok && p2.rides.length === 1 && p2.total === 2);
  } finally {
    await close();
  }
});

test("صفحه‌ی اول: بدون داده ⇒ بدون آمار/نظر؛ نظر فقط از راننده‌ی ≥۳ نظر (قاعده‌ی حریم خصوصی)", async () => {
  const empty = await makeTestContainer([]);
  try {
    const h = await getHomeHighlights(empty.c);
    assert.deepEqual(h.reviews, []);
    assert.ok(h.stats === null || (h.stats.openRides === 0));
  } finally {
    await empty.close();
  }
  const { c, close } = await makeTestContainer([["دانشگاه سمنان", "اصفهان"]], { reviews: 3 });
  try {
    const h = await getHomeHighlights(c);
    assert.equal(h.stats, null); // کمتر از ۵ سفر ⇒ آمار نمایش داده نمی‌شود (اعداد کوچک ضعیف‌اند)
    assert.equal(h.reviews.length, 1);
    assert.ok(h.reviews[0]!.rating >= 4 && h.reviews[0]!.comment.length >= 10);
    assert.ok(!/\d{5,}/.test(JSON.stringify(h.reviews.map((r) => [r.comment, r.reviewerFirstName, r.driverFirstName])))); // هیچ شماره‌ای در متن/نام‌ها نیست
  } finally {
    await close();
  }
  const two = await makeTestContainer([["دانشگاه سمنان", "اصفهان"]], { reviews: 2 });
  try {
    assert.deepEqual((await getHomeHighlights(two.c)).reviews, []); // کمتر از ۳ نظر ⇒ نمایش داده نمی‌شود
  } finally {
    await two.close();
  }
});

test("حالت تاریک: توکن‌ها، دو مسیر (سیستم/انتخاب کاربر) یکسان؛ کوکی ساده و بدون JS درون‌خطی", () => {
  const css = src("app/globals.css");
  const media = css.slice(css.indexOf("@media (prefers-color-scheme: dark)"));
  const explicit = css.slice(css.indexOf(':root[data-theme="dark"] {'));
  const tokens = (s: string) => [...s.matchAll(/--([a-z0-9-]+): ([^;]+);/g)].map((m) => `${m[1]}:${m[2]}`);
  const mediaBlock = media.slice(0, media.indexOf("}\n"));
  const a = tokens(mediaBlock);
  const b = tokens(explicit.slice(0, explicit.indexOf("}\n")));
  assert.ok(a.length >= 35);
  assert.deepEqual(a, b);
  assert.match(css, /color-scheme: dark/);
  const layout = src("app/layout.tsx");
  assert.match(layout, /hs_theme/);
  assert.ok(!/dangerouslySetInnerHTML|<script/.test(layout), "اسکریپت درون‌خطی نباید اضافه شود (CSP)");
  const toggle = src("components/layout/ThemeToggle.tsx");
  assert.match(toggle, /\/api\/theme/);
  assert.match(src("app/api/theme/route.ts"), /light.*dark|"dark"/s);
  assert.match(src("app/api/theme/route.ts"), /SameSite=Lax/);
  assert.ok(!/localStorage/.test(toggle));
  assert.match(src("components/layout/SiteHeader.tsx"), /<ThemeToggle/);
});

test("وصل‌شدن UI: تب‌های نوع سفر، حالت خالی، نشان نوع سفر، راهنمای فرم ثبت", () => {
  assert.match(src("app/search/page.tsx"), /scope-tabs/);
  assert.match(src("app/search/page.tsx"), /<SearchEmpty/);
  assert.match(src("components/rides/RideCardView.tsx"), /SCOPE_LABELS/);
  assert.match(src("app/rides/[id]/page.tsx"), /rideScope/);
  assert.match(src("components/rides/RideWizard.tsx"), /rideScope/);
  assert.match(src("components/rides/RideWizard.tsx"), /needOriginCity[\s\S]*IRAN_CITIES/);
  assert.match(src("components/rides/RideWizard.tsx"), /json: \{ \.\.\.eff/);
  assert.match(src("app/page.tsx"), /scope=intercity/);
  assert.match(src("app/page.tsx"), /scope=city/);
  assert.match(src("app/page.tsx"), /getHomeHighlights/);
  assert.ok(!/https?:\/\//.test(src("components/rides/SearchEmpty.tsx")));
});

test("آمار صفحه‌ی اول: از ۵ سفر به بالا نمایش داده می‌شود", async () => {
  const { c } = await makeTestContainer(Array.from({ length: 5 }, (_, i) => ["دانشگاه سمنان", i % 2 ? "اصفهان" : "تهران"] as [string, string]));
  const h = await getHomeHighlights(c);
  assert.ok(h.stats && h.stats.openRides === 5);
});

test("برچسب با شهر انتخاب‌شده: «دانشگاه شریف، تهران» ⇒ تهران و «میدان آزادی» + مقصد هم‌شهر ⇒ داخل‌شهری", () => {
  assert.equal(rideScope("دانشگاه شریف، تهران", "اصفهان"), "intercity");
  assert.equal(rideScope("دانشگاه شریف، تهران", "میدان آزادی، تهران"), "intracity");
});

test("صفحه‌های سروری فقط «کامپوننت» از فایل‌های \"use client\" import می‌کنند (نه تابع/ثابت؛ خطای Next در زمان اجرا)", async () => {
  const { readdirSync, statSync, existsSync } = await import("node:fs");
  const { dirname, resolve } = await import("node:path");
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const bad: string[] = [];
  for (const f of walk(join(root, "app")).filter((x) => /\.(tsx)$/.test(x))) {
    const code = readFileSync(f, "utf8");
    if (/^\s*["']use client["']/.test(code)) continue;
    for (const m of code.matchAll(/import\s+\{([^}]*)\}\s+from\s+"(\.[^"]+)"/g)) {
      const target = ["", ".tsx", ".ts"].map((e) => resolve(dirname(f), m[2]! + e)).find((p) => existsSync(p) && statSync(p).isFile());
      if (!target || !/^\s*["']use client["']/.test(readFileSync(target, "utf8"))) continue;
      for (const raw of m[1]!.split(",").map((x) => x.trim()).filter(Boolean)) {
        if (raw.startsWith("type ")) continue;
        const name = raw.split(/\s+as\s+/)[0]!.trim();
        if (!/^[A-Z]/.test(name)) bad.push(`${f.replace(root, "")}: ${name}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});
