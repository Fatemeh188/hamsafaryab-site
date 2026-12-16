import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(root, p), "utf8");
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));

test("تصویرسازی‌ها: همه تزئینی (aria-hidden)، بدون عکس/درخواست بیرونی/HTML خام/متن کاربر", () => {
  const files = walk(join(root, "components", "illustrations"));
  assert.ok(files.length >= 3);
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    assert.ok(!/dangerouslySetInnerHTML|<img|<image|https?:\/\/|"use client"|useEffect|useState/.test(s), `${f} ممنوعه دارد`);
  }
  for (const f of ["HeroScene.tsx", "StepArt.tsx", "Person.tsx"]) assert.match(src(`components/illustrations/${f}`), /aria-hidden="true"/);
});

test("انیمیشن‌ها: فقط وقتی کاربر «کاهش حرکت» نخواسته؛ هیچ animation بیرون از آن بلوک نیست (به‌جز اسپینر/اسکلت قدیمی)", () => {
  const css = src("app/globals.css");
  const part = css.slice(css.indexOf("فاز ۱۶"));
  const i = part.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(i > 0, "بلوک no-preference نیست");
  const outside = part.slice(0, i);
  assert.ok(!/\banimation\s*:/.test(outside), "animation بیرون از بلوک no-preference");
  assert.ok(!/url\(/.test(part));
});

test("رنگ‌های صحنه: توکن --sc-* در حالت روشن و هر دو مسیر تاریک تعریف شده‌اند", () => {
  const css = src("app/globals.css");
  const names = ["--sc-sun", "--sc-far", "--sc-hill1", "--sc-road", "--sc-stars", "--accent", "--car-body", "--car-glass"];
  const first = css.indexOf("@media (prefers-color-scheme: dark)");
  const light = css.slice(0, first);
  const media = css.slice(first, css.indexOf(':root[data-theme="dark"] {'));
  const explicit = css.slice(css.indexOf(':root[data-theme="dark"] {'));
  for (const n of names) {
    assert.match(light, new RegExp(`${n}:`), `روشن: ${n}`);
    assert.match(media, new RegExp(`${n}:`), `تاریک(سیستم): ${n}`);
    assert.match(explicit, new RegExp(`${n}:`), `تاریک(انتخاب): ${n}`);
  }
});

test("صفحه‌ی اول: صحنه‌ی متحرک، چطور کار می‌کند، بنر راننده؛ و پیوندهای قبلی سر جایشان", () => {
  const p = src("app/page.tsx");
  for (const k of ["<HeroScene />", "<HowItWorks />", "<DriverCta />", "<PopularRoutes />", "getHomeHighlights", "scope=intercity", "scope=city", 'action="/search"']) assert.ok(p.includes(k), k);
  assert.match(src("components/home/HowItWorks.tsx"), /جستجو کن[\s\S]*درخواست بده[\s\S]*هماهنگ کن[\s\S]*سفر کن/);
  assert.match(src("components/home/DriverCta.tsx"), /href="\/rides\/new"/);
  assert.ok(!/تضمین|۱۰۰٪|هزار کاربر/.test(src("components/home/DriverCta.tsx") + src("components/home/HowItWorks.tsx")), "ادعای اغراق‌آمیز");
});

test("صفحه‌های داخلی: سربرگ تصویری و حالت خالی تصویری؛ عنوان‌ها و متن‌های قبلی حفظ شده", () => {
  const banners: Array<[string, string]> = [
    ["app/search/page.tsx", "جستجوی سفر"],
    ["app/dashboard/page.tsx", "سلام"],
    ["app/profile/page.tsx", "پروفایل من"],
    ["app/groups/page.tsx", "گروه تاکسی"],
    ["components/chat/ConversationList.tsx", "پیام‌ها"],
    ["components/dashboard/NotificationList.tsx", "اعلان‌ها"],
    ["components/rides/MyRides.tsx", "سفرهای من"],
    ["components/rides/MyRequests.tsx", "درخواست‌های من"],
    ["components/rides/VehiclesManager.tsx", "خودروهای من"],
    ["components/rides/RideWizard.tsx", "ثبت سفر"],
    ["components/groups/GroupForm.tsx", "ساخت گروه تاکسی"],
  ];
  for (const [f, t] of banners) {
    const s = src(f);
    assert.match(s, /<PageBanner/, `${f}: PageBanner`);
    assert.ok(s.includes(t), `${f}: عنوان «${t}»`);
    assert.ok(!/<h1 style=\{\{ fontSize: "1\.8rem" \}\}>/.test(s) || f.includes("groups/page"), `${f}: h1 قدیمی`);
  }
  for (const f of ["components/chat/ConversationList.tsx", "components/dashboard/NotificationList.tsx", "components/rides/MyRides.tsx", "components/rides/MyRequests.tsx", "components/rides/VehiclesManager.tsx", "app/dashboard/page.tsx"]) assert.match(src(f), /<EmptyState/, f);
  const ui = src("components/layout/PageBanner.tsx") + src("components/ui/EmptyState.tsx");
  assert.ok(!/server\/|dangerouslySetInnerHTML|<img|https?:\/\//.test(ui));
  assert.match(src("components/layout/PageBanner.tsx"), /aria-hidden="true"/);
});

test("هر صفحه فقط یک h1 دارد (سربرگ تصویری جای h1 قبلی را گرفته، نه اضافه‌اش)", () => {
  for (const f of ["components/layout/PageBanner.tsx"]) assert.equal((src(f).match(/<h1/g) ?? []).length, 1);
  for (const f of ["components/chat/ConversationList.tsx", "components/rides/MyRides.tsx", "components/rides/MyRequests.tsx", "components/rides/VehiclesManager.tsx", "components/rides/RideWizard.tsx", "components/dashboard/NotificationList.tsx"]) assert.equal((src(f).match(/<h1/g) ?? []).length, 0, f);
});
