import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AVATAR_TONES, avatarInitial, avatarTone } from "../../lib/ui/avatar";
import { FALLBACK_CAR_COLOR, carColorHex } from "../../lib/ui/car";
import { validateNotes } from "../../lib/validation/rides";

const root = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(root, p), "utf8");

test("آواتار: رنگ ثابت و در بازه؛ حرف اول؛ نام خالی بی‌خطر", () => {
  for (const n of ["رضا", "مریم", "نیلوفر", "Ali", "😀"]) {
    const t = avatarTone(n);
    assert.ok(Number.isInteger(t) && t >= 0 && t < AVATAR_TONES);
    assert.equal(avatarTone(n), t); // قطعی
  }
  assert.equal(avatarInitial("  رضا کریمی "), "ر");
  assert.equal(avatarInitial(""), "؟");
  assert.equal(avatarInitial("   "), "؟");
  assert.notEqual(new Set(["رضا", "مریم", "امیر", "نگار", "پویا", "الهام", "سارا", "کیان"].map(avatarTone)).size, 1); // همه یک رنگ نیستند
});

test("رنگ خودرو: نام فارسی (با نیم‌فاصله/املای عربی) به رنگ بدنه؛ ناشناخته ⇒ خاکستری ملایم", () => {
  assert.equal(carColorHex("سفید"), "#f4f5f7");
  assert.equal(carColorHex("نقره‌ای"), carColorHex("نقره ای"));
  assert.equal(carColorHex("نقره‌ای"), "#c5cad3");
  assert.equal(carColorHex("مشكي"), "#252a35"); // ک/ي عربی
  assert.equal(carColorHex("سرمه‌ای"), "#1f3a6e"); // قبل از «آبی»
  assert.equal(carColorHex("آبی"), "#2f6fd6");
  assert.equal(carColorHex("قرمز"), "#c0392b");
  assert.equal(carColorHex("رنگ عجیب"), FALLBACK_CAR_COLOR);
  assert.equal(carColorHex(""), FALLBACK_CAR_COLOR);
  // خروجی همیشه رنگ هگز امن است (هرگز متن کاربر در style/svg نمی‌رود)
  assert.match(carColorHex("<script>"), /^#[0-9a-f]{6}$/i);
});

test("تصویرسازی‌ها: تزئینی، بدون عکس/درخواست بیرونی، بدون import از server، بدون HTML خام", () => {
  for (const f of ["components/ui/Avatar.tsx", "components/ui/CarIllustration.tsx", "components/home/PopularRoutes.tsx"]) {
    const s = src(f);
    assert.ok(!/from "[^"]*\/server\//.test(s), `${f} از server می‌خواند`);
    assert.ok(!/dangerouslySetInnerHTML|<img|<image|https?:\/\//.test(s), `${f} منبع بیرونی/HTML خام دارد`);
    assert.ok(/aria-hidden/.test(s), `${f} باید تزئینی (aria-hidden) باشد`);
  }
  assert.ok(!/useEffect|useState|"use client"/.test(src("components/ui/Avatar.tsx") + src("components/ui/CarIllustration.tsx") + src("components/home/PopularRoutes.tsx")), "باید کامپوننت سروری ساده باشند");
});

test("وصل‌شدن به صفحه‌ها: کارت سفر، جزئیات سفر، نمایه‌ی راننده، صفحه‌ی اول", () => {
  assert.match(src("components/rides/RideCardView.tsx"), /Avatar[\s\S]*CarIllustration|CarIllustration[\s\S]*Avatar/);
  assert.match(src("app/rides/[id]/page.tsx"), /CarIllustration/);
  assert.match(src("app/rides/[id]/page.tsx"), /<Avatar /);
  assert.match(src("app/drivers/[id]/page.tsx"), /<Avatar name=\{d\.firstName\}/);
  assert.match(src("app/drivers/[id]/page.tsx"), /<Avatar name=\{r\.reviewerFirstName\}/);
  assert.match(src("app/page.tsx"), /<PopularRoutes \/>/);
  // آواتار هر راننده در کارت و نمایه یکی است (هر دو فقط با نام)
  assert.ok(!/seed=/.test(src("app/drivers/[id]/page.tsx")));
});

test("مسیرهای پرطرفدار: لینک جستجوی معتبر با پارامترهای origin/destination که صفحه‌ی جستجو می‌شناسد", () => {
  const s = src("components/home/PopularRoutes.tsx");
  assert.match(s, /\/search\?\$\{new URLSearchParams\(\{ origin: r\.from, destination: r\.to \}\)/);
  assert.match(src("app/search/page.tsx"), /"origin", "destination"|origin.*destination/s);
  const routes = [...s.matchAll(/from: "([^"]+)", to: "([^"]+)"/g)];
  assert.equal(routes.length, 6);
  for (const [, a, b] of routes) assert.notEqual(a, b);
});

test("داده‌ی نمایشی (npm run demo -- rich): فقط local، فقط داده‌ی ساختگی، نظرها مجاز و بدون شماره/لینک", () => {
  const s = src("scripts/seed-demo.ts");
  assert.match(s, /appEnv !== "local"/);
  assert.match(s, /cmd === "rich"/);
  assert.match(s, /"09190000\d\d"|09190000\d\d/); // شماره‌های ساختگی رزرو
  // هر متن نظر باید از اعتبارسنج واقعی سایت رد شود (بدون شماره/لینک/آیدی)
  const block = s.slice(s.indexOf("const COMMENTS"), s.indexOf("async function ensureDemoUser"));
  const comments = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]!).filter((t) => /[؀-ۿ]/.test(t));
  assert.ok(comments.length >= 8);
  for (const t of comments) {
    const v = validateNotes(t, 500, "نظر");
    assert.ok(v.ok, `نظر نمونه رد شد: ${t}`);
  }
  // برنامه‌ی نظرها: ≥۳ نظر برای چند راننده تا میانگین دیده شود، و یک راننده با <۳ برای حالت «بدون میانگین»
  const plan = s.match(/const REVIEW_PLAN: number\[\]\[\] = (\[\[[^;]+\]\]);/);
  assert.ok(plan);
  const lens = (JSON.parse(plan![1]!) as number[][]).map((a) => a.length);
  assert.ok(lens.filter((n) => n >= 3).length >= 3 && lens.some((n) => n > 0 && n < 3) && lens.includes(0));
  for (const rs of JSON.parse(plan![1]!) as number[][]) for (const r of rs) assert.ok(r >= 1 && r <= 5);
});

test("CSS: آواتار و کارت‌های مسیر؛ هیچ url() بیرونی تازه‌ای اضافه نشده", () => {
  const css = src("app/globals.css");
  const part = css.slice(css.indexOf("فاز ۱۴"));
  for (let i = 0; i < 8; i++) assert.match(part, new RegExp(`\\.avatar\\[data-tone="${i}"\\]`));
  for (let i = 0; i < 6; i++) assert.match(part, new RegExp(`\\.route-tile\\[data-tone="${i}"\\]`));
  assert.ok(!/url\(/.test(part));
  assert.match(part, /prefers-reduced-motion/);
});

test("هیچ فایل تصویر باینری تازه‌ای وارد کد برنامه نشده (فقط SVG درون‌خطی)", () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (n === "node_modules" || n === ".next" ? [] : statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const bad = [...walk(join(root, "components")), ...walk(join(root, "lib"))].filter((f) => /\.(png|jpe?g|gif|webp|avif)$/i.test(f));
  assert.deepEqual(bad, []);
});
