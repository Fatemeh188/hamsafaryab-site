import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSearchParams } from "../../lib/validation/search";
import { searchPublicRides } from "../../server/rides/public";
import { HOUR_OPTIONS } from "../../lib/ui/time-options";
import { makeTestContainer } from "./helpers-phase15";

const root = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(root, p), "utf8");

test("بازه‌ی ساعت: پارامترها اختیاری‌اند؛ مقدار نامعتبر یا برعکس ⇒ خطای فیلد", () => {
  const ok = parseSearchParams(new URLSearchParams("timeFrom=07:00&timeTo=۱۰:۳۰"));
  assert.ok(ok.ok && ok.value.timeFrom === 420 && ok.value.timeTo === 630);
  const none = parseSearchParams(new URLSearchParams());
  assert.ok(none.ok && none.value.timeFrom === undefined && none.value.timeTo === undefined);
  const bad = parseSearchParams(new URLSearchParams("timeFrom=25:00"));
  assert.ok(!bad.ok && bad.fields.timeFrom);
  const rev = parseSearchParams(new URLSearchParams("timeFrom=12:00&timeTo=08:00"));
  assert.ok(!rev.ok && rev.fields.timeTo);
});

test("بازه‌ی ساعت: فقط سفرهای داخل بازه (وقت تهران، دو سر بسته) و شمارنده‌ها هم‌خوان", async () => {
  const { c, close } = await makeTestContainer([
    ["دانشگاه سمنان", "اصفهان"],
    ["دانشگاه سمنان", "میدان مشاهیر، سمنان"],
  ]); // هر دو ساعت ۰۹:۰۰ تهران
  try {
    const inside = await searchPublicRides(c, new URLSearchParams("timeFrom=08:00&timeTo=10:00"));
    assert.ok(inside.ok && inside.total === 2 && inside.counts.all === 2);
    const edge = await searchPublicRides(c, new URLSearchParams("timeFrom=09:00&timeTo=09:00"));
    assert.ok(edge.ok && edge.total === 2);
    const after = await searchPublicRides(c, new URLSearchParams("timeFrom=10:00"));
    assert.ok(after.ok && after.total === 0 && after.counts.all === 0);
    const before = await searchPublicRides(c, new URLSearchParams("timeTo=08:59"));
    assert.ok(before.ok && before.total === 0);
    const withScope = await searchPublicRides(c, new URLSearchParams("timeFrom=08:00&timeTo=10:00&scope=intercity"));
    assert.ok(withScope.ok && withScope.total === 1 && withScope.counts.city === 1);
  } finally {
    await close();
  }
});

test("بازه‌ی ساعت: ۲۴ گزینه‌ی فارسی؛ فرم صفحه‌ی اول و فیلتر جستجو آن را دارند", () => {
  assert.equal(HOUR_OPTIONS.length, 24);
  assert.equal(HOUR_OPTIONS[7]!.value, "07:00");
  assert.match(HOUR_OPTIONS[7]!.label, /^[۰-۹]{2}:[۰-۹]{2}$/);
  assert.match(src("app/page.tsx"), /<TimeRangeFields\s*\/>/);
  assert.match(src("components/rides/SearchFilters.tsx"), /<TimeRangeFields/);
  assert.match(src("app/search/page.tsx"), /"timeFrom", "timeTo"/);
  assert.match(src("components/rides/TimeRangeFields.tsx"), /name="timeFrom"[\s\S]*name="timeTo"/);
});

import { suggestedRoutes, userCity } from "../../lib/geo/suggested";
import { rideScope } from "../../lib/geo/cities";

test("مسیر پیشنهادی: بین‌شهری همیشه یک سمتش شهر کاربر است (رفت و برگشت)", () => {
  const r = suggestedRoutes("دانشگاه سمنان", "سمنان")!;
  assert.equal(r.cityName, "سمنان");
  assert.ok(r.intercity.length >= 3);
  for (const x of r.intercity) assert.ok(x.from === "سمنان" || x.to === "سمنان", `${x.from} ← ${x.to}`);
  assert.ok(r.intercity.some((x) => x.from === "سمنان") && r.intercity.some((x) => x.to === "سمنان"));
  assert.ok(r.intercity.every((x) => x.from !== x.to));
});

test("مسیر پیشنهادی: داخل‌شهری یک سمتش دانشگاه یا خوابگاه است؛ نقطه‌های تأییدشده‌ی سمنان", () => {
  const r = suggestedRoutes("دانشگاه سمنان", "سمنان")!;
  const campus = ["سردر اصلی دانشگاه", "خوابگاه فرزانگان", "خوابگاه فرهیختگان"];
  for (const x of r.city) assert.ok(campus.includes(x.from) || campus.includes(x.to), `${x.from} ← ${x.to}`);
  const all = r.city.flatMap((x) => [x.from, x.to]);
  assert.ok(all.includes("خوابگاه فرزانگان") && all.includes("میدان مشاهیر"));
  assert.ok(all.includes("ایستگاه راه‌آهن") || all.includes("پاساژ ققنوس"));
});

test("مسیر پیشنهادی: دانشگاه‌های دیگر فقط نقطه‌های قطعی؛ بدون شهر ⇒ null؛ شهر از نام هم پیدا می‌شود", () => {
  const t = suggestedRoutes("دانشگاه صنعتی شریف", "تهران")!;
  assert.ok(t.intercity.every((x) => x.from === "تهران" || x.to === "تهران") && t.intercity.every((x) => x.from !== x.to));
  assert.ok(t.city.every((x) => [x.from, x.to].some((p) => p === "دانشگاه صنعتی شریف")));
  assert.ok(t.city.flatMap((x) => [x.from, x.to]).every((p) => p === "دانشگاه صنعتی شریف" || p === "ترمینال مسافربری"));
  assert.equal(userCity("دانشگاه فردوسی مشهد", null), "مشهد");
  assert.equal(suggestedRoutes("مؤسسه‌ی ناشناخته", null), null);
});

test("مسیر پیشنهادی: صفحه‌ی اول فقط برای کاربر دانشگاه‌دار؛ لینک‌ها جستجوی معتبرند؛ بدون import تابع از client", () => {
  const page = src("app/page.tsx");
  assert.match(page, /getSuggestedRoutes\(c, viewer\?\.id \?\? null\)/);
  assert.match(page, /suggested \? <SuggestedRoutes/);
  assert.ok(page.indexOf("<SuggestedRoutes") < page.indexOf("<PopularRoutes"));
  const comp = src("components/home/SuggestedRoutes.tsx");
  assert.ok(!comp.includes('"use client"'));
  assert.match(comp, /\/search\?\$\{new URLSearchParams\(\{ origin: from, destination: to \}\)/);
  assert.ok(rideScope("خوابگاه فرزانگان، سمنان", "میدان مشاهیر، سمنان") === "intracity");
});

// ───── فاز ۱۸: نقش‌ها و برداشتن مسافر توسط راننده ─────
import { parseRole, NAV_BY_ROLE, BOTTOM_BY_ROLE } from "../../lib/ui/role";

test("نقش: فقط passenger/driver؛ هر چیز دیگر ⇒ مسافر؛ منوی هر نقش مسیرهای خودش را دارد", () => {
  assert.equal(parseRole("driver"), "driver");
  assert.equal(parseRole("passenger"), "passenger");
  for (const v of [undefined, null, "admin", "", 1, "DRIVER"]) assert.equal(parseRole(v), "passenger");
  assert.ok(NAV_BY_ROLE.driver.some((n) => n.href === "/rides/new") && NAV_BY_ROLE.driver.some((n) => n.href === "/rides/mine"));
  assert.ok(NAV_BY_ROLE.passenger.some((n) => n.href === "/search") && NAV_BY_ROLE.passenger.some((n) => n.href === "/requests"));
  assert.ok(!NAV_BY_ROLE.passenger.some((n) => n.href === "/rides/new"));
  assert.equal(BOTTOM_BY_ROLE.driver.length, 5);
  assert.equal(BOTTOM_BY_ROLE.passenger.length, 4);
});

test("نقش: کوکی ساده از مسیر استاندارد؛ هدر کلید دارد؛ بدون JS درون‌خطی و بدون مجوز", () => {
  const r = src("app/api/role/route.ts");
  assert.match(r, /route\(getContainer/);
  assert.match(r, /role !== "passenger" && role !== "driver"/);
  assert.ok(!/document\.cookie/.test(src("components/layout/RoleSwitch.tsx")));
  assert.match(src("components/layout/SiteHeader.tsx"), /<RoleSwitch/);
  assert.match(src("app/layout.tsx"), /getCurrentRole\(\)/);
  assert.match(src("app/dashboard/page.tsx"), /role === "driver"/);
});
