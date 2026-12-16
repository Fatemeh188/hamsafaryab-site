import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { createRide } from "../../server/rides/service";
import { createRequest, decideRequest } from "../../server/requests/service";
import { createReport } from "../../server/reports/service";
import { getAdminStats, parseDays, STATS_POLICY, tehranDayKey } from "../../server/admin/stats";

const ROOT = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(ROOT, p), "utf8");
const DAY = 86_400_000;

async function student(kit: TestKit, uni: string, phone: string, name: string, num: string) {
  const w = await loginAs(kit, phone);
  await updateMe(kit.c, w.user.id, { displayName: name, universityId: uni, fieldOfStudy: "مهندسی", studentNumber: num });
  kit.store.profiles.get(w.user.id)!.verificationState = "approved";
  return w;
}

test("سری روزانه: صفرپرکن، مرتب، مرز روز تهران، پنجره‌ی ۷/۳۰/۹۰", async () => {
  const kit = makeKit(); // اکنون: 2026-11-09T10:00Z = ۱۳:۳۰ تهران
  const admin = await loginAs(kit, "09120000000", "admin");
  // MemoryStore.createUser زمان واقعی سیستم را می‌گذارد (نه ساعت تست)؛ برای تست زمان را صریح می‌گذاریم
  kit.store.users.get(admin.user.id)!.createdAt = kit.clock.now;
  const mk = async (phone: string, createdAt: Date) => {
    const w = await loginAs(kit, phone);
    kit.store.users.get(w.user.id)!.createdAt = createdAt;
    return w;
  };
  const now = kit.clock.now;
  await mk("09120000001", now); // امروز
  const B = await mk("09120000002", new Date(now.getTime() - DAY)); // 11-08
  const C = await mk("09120000003", new Date(now.getTime() - 3 * DAY)); // 11-06
  await mk("09120000004", new Date(now.getTime() - 40 * DAY)); // فقط ۹۰ روزه
  await mk("09120000005", new Date(now.getTime() - 100 * DAY)); // بیرون از همه
  await mk("09120000006", new Date("2026-11-08T20:45:00Z")); // ۰۰:۱۵ تهران ⇒ 11-09
  await mk("09120000007", new Date("2026-11-08T20:15:00Z")); // ۲۳:۴۵ تهران ⇒ 11-08
  assert.equal(tehranDayKey(new Date("2026-11-08T20:45:00Z")), "2026-11-09");
  assert.equal(tehranDayKey(new Date("2026-11-08T20:15:00Z")), "2026-11-08");

  for (const days of [7, 30, 90] as const) {
    const r = await getAdminStats(kit.c, admin.user, days);
    assert.ok(r.ok);
    if (!r.ok) return;
    const s = r.value;
    assert.equal(s.days, days);
    const u = s.series.users;
    assert.equal(u.length, days);
    assert.equal(u[u.length - 1]!.day, "2026-11-09", "تازه‌ترین روز آخر");
    assert.equal(u[0]!.day, tehranDayKey(new Date(now.getTime() - (days - 1) * DAY)), "قدیمی‌ترین روز اول");
    assert.deepEqual(u.map((p) => p.day), [...u.map((p) => p.day)].sort(), "ترتیب صعودی");
    assert.equal(new Set(u.map((p) => p.day)).size, days, "روز تکراری/جاافتاده نیست");
    const n = (d: string) => u.find((p) => p.day === d)!.n;
    assert.equal(n("2026-11-09"), 3); // مدیر + کاربر امروز + مرز ۰۰:۱۵
    assert.equal(n("2026-11-08"), 2); // B + مرز ۲۳:۴۵
    assert.equal(n("2026-11-06"), 1); // C
    assert.equal(n("2026-11-07"), 0, "روز بدون رکورد صفر است");
    assert.equal(s.windowTotals.users, days === 90 ? 7 : 6, `جمع بازه ${days}`);
    assert.ok(u.every((p) => /^\d{1,2}\/\d{1,2}$|^[۰-۹]{1,2}\/[۰-۹]{1,2}$/.test(p.label)), "برچسب جلالی کوتاه");
  }
  // ورودی نامعتبر ⇒ ۳۰ روز
  const d = await getAdminStats(kit.c, admin.user, "999");
  assert.ok(d.ok && d.value.days === STATS_POLICY.defaultDays);
  void B;
  void C;
});

test("توزیع وضعیت‌ها و جمع‌ها با واقعیت می‌خواند", async () => {
  const kit = makeKit();
  const uni = await seedUniversity(kit);
  const admin = await loginAs(kit, "09120000000", "admin");
  const D = await student(kit, uni, "09121110000", "علی رضایی", "400000001");
  const P1 = await student(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const P2 = await student(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const v = await createVehicle(kit.c, D.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, D.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000 });
  if (!r.ok) throw new Error("ride");
  const q1 = await createRequest(kit.c, P1.user, r.ride.id, {});
  const q2 = await createRequest(kit.c, P2.user, r.ride.id, {});
  if (!q1.ok || !q2.ok) throw new Error("req");
  assert.ok((await decideRequest(kit.c, D.user, q1.request.id, "accept")).ok);
  assert.ok((await createReport(kit.c, P1.user, { targetType: "ride", targetId: r.ride.id, category: "spam", description: "این سفر مشکوک به اسپم است" })).ok);
  kit.store.users.get(P2.user.id)!.status = "suspended";
  for (const u of kit.store.users.values()) u.createdAt = kit.clock.now; // ساعت واقعی ≠ ساعت تست (فقط در MemoryStore)

  const res = await getAdminStats(kit.c, admin.user);
  assert.ok(res.ok);
  if (!res.ok) return;
  const s = res.value;
  assert.deepEqual(s.users, { total: 4, active: 3, suspended: 1, deleted: 0 });
  assert.deepEqual(s.breakdown.rides, { published: 1 });
  assert.deepEqual(s.breakdown.requests, { accepted: 1, pending: 1 });
  assert.deepEqual(s.breakdown.reports, { open: 1 });
  assert.equal(s.breakdown.verification.approved, 3);
  assert.deepEqual(s.breakdown.groups, {});
  assert.deepEqual(s.breakdown.reviews, {});
  assert.deepEqual(s.windowTotals, { users: 4, rides: 1, requests: 2, reports: 1 });
  assert.equal(s.series.rides.at(-1)!.n, 1);
});

test("ورودی روز: فقط ۷/۳۰/۹۰؛ هر چیز دیگر ⇒ ۳۰", () => {
  for (const ok of [7, 30, 90, "7", "30", "90"]) assert.equal(parseDays(ok), Number(ok));
  for (const bad of ["", "abc", "-1", "0", "31", "1000", "30 OR 1=1", "۷", "7.5", null, undefined, 30.5, NaN, ["7"], {}, true]) assert.equal(parseDays(bad), 30, String(bad));
});

test("دسترسی: فقط ادمین فعال؛ ناظر/دانشجو/تعلیق‌شده/حذف‌شده ⇒ ۴۰۴ و بدون هیچ پرس‌وجو", async () => {
  const kit = makeKit();
  const admin = await loginAs(kit, "09120000000", "admin");
  const mod = await loginAs(kit, "09120000001", "moderator");
  const stu = await loginAs(kit, "09120000002");
  const susp = await loginAs(kit, "09120000003", "admin");
  const gone = await loginAs(kit, "09120000004", "admin");
  kit.store.users.get(susp.user.id)!.status = "suspended";
  kit.store.users.get(gone.user.id)!.status = "deactivated";
  let queries = 0;
  const a = kit.store.countByStatus.bind(kit.store);
  const b = kit.store.countCreatedByDay.bind(kit.store);
  kit.store.countByStatus = async (g) => (queries++, a(g));
  kit.store.countCreatedByDay = async (s, d) => (queries++, b(s, d));

  for (const who of [mod, stu, susp, gone]) assert.deepEqual(await getAdminStats(kit.c, who.user), { ok: false, code: "NOT_FOUND" });
  assert.deepEqual(await getAdminStats(kit.c, null as never), { ok: false, code: "NOT_FOUND" });
  assert.equal(queries, 0, "غیرمجاز نباید به دیتابیس برسد");
  assert.ok((await getAdminStats(kit.c, admin.user)).ok);
  assert.ok(queries > 0);
});

test("حریم خصوصی: خروجی فقط شمارش است؛ شناسه/نام/شماره/هش ندارد", async () => {
  const kit = makeKit();
  const uni = await seedUniversity(kit);
  const admin = await loginAs(kit, "09120000000", "admin");
  const D = await student(kit, uni, "09121110000", "علی رضایی", "400000001");
  const res = await getAdminStats(kit.c, admin.user);
  assert.ok(res.ok);
  if (!res.ok) return;
  assert.deepEqual(Object.keys(res.value).sort(), ["breakdown", "days", "generatedAt", "series", "users", "windowTotals"]);
  const json = JSON.stringify(res.value);
  const du = kit.store.users.get(D.user.id)!;
  for (const secret of ["9121110000", "علی", "رضایی", "400000001", du.phoneHash, du.phoneEnc, D.user.id, admin.user.id, "تهران"]) assert.ok(!json.includes(secret), `نشت: ${secret}`);
  assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/.test(json), "هیچ UUID نباید باشد");
  // فقط‌خواندنی: اجرای دوباره چیزی را تغییر نمی‌دهد
  const before = JSON.stringify([...kit.store.users.values()]);
  await getAdminStats(kit.c, admin.user, 90);
  assert.equal(JSON.stringify([...kit.store.users.values()]), before);
});

test("UI و پیکربندی: صفحه‌ی آمار فقط ادمین، بدون ایندکس، پویا؛ نمودار سروری و دسترس‌پذیر", () => {
  const page = src("app/admin/stats/page.tsx");
  assert.match(page, /requireStaffPage\(\)/);
  assert.match(page, /if \(!r\.ok\) notFound\(\)/);
  assert.match(page, /dynamic = "force-dynamic"/);
  assert.match(page, /index: false/);
  assert.match(page, /aria-current/);
  const chart = src("components/admin/BarChart.tsx");
  assert.ok(!/use client/.test(chart), "نمودار باید Server Component باشد (بدون JS)");
  assert.match(chart, /role="img"/);
  assert.match(chart, /aria-label=\{summary\}/);
  assert.match(chart, /<table/, "جدول داده‌ها جایگزین متنی نمودار");
  assert.match(chart, /<title>/, "tooltip هر میله");
  const nav = src("components/admin/AdminNav.tsx");
  assert.match(nav, /isAdmin \? <Link href="\/admin\/stats"/);
  const css = src("app/globals.css");
  for (const cls of [".chart-bar", ".chart-figure", ".chart-text", ".chart-axis", ".chart-table"]) assert.ok(css.includes(cls), cls);
  assert.ok(src("app/robots.ts").includes('"/admin"'));
});
