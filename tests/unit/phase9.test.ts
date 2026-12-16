import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { cancelRide, completeRide, createRide } from "../../server/rides/service";
import { getRideDetail } from "../../server/rides/public";
import { createRequest, decideRequest, REQUEST_POLICY } from "../../server/requests/service";
import { createReview, MIN_REVIEWS_FOR_AVERAGE, REVIEW_POLICY } from "../../server/reviews/service";
import { setReviewVisibility, suspendUser, MODERATION_POLICY } from "../../server/admin/service";
import { getPublicDriverProfile } from "../../server/drivers/public";
import { CHAT_POLICY } from "../../server/chat/service";
import { GROUP_POLICY } from "../../server/groups/service";
import { OTP_POLICY } from "../../server/auth/otp";
import { VERIFICATION_POLICY } from "../../server/users/verification";
import { RIDE_POLICY } from "../../lib/validation/rides";
import { toPersianDigits } from "../../lib/i18n/digits";
import { ABOUT, FAQ, PRIVACY, RULES } from "../../lib/content/info";
import { PRIVATE_PATH_PREFIXES } from "../../lib/security/csp";

const ROOT = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(ROOT, p), "utf8");

async function student(kit: TestKit, uni: string, phone: string, name: string, num: string) {
  const w = await loginAs(kit, phone);
  await updateMe(kit.c, w.user.id, { displayName: name, universityId: uni, fieldOfStudy: "مهندسی", studentNumber: num });
  kit.store.profiles.get(w.user.id)!.verificationState = "approved";
  return w;
}

/** راننده + سه مسافر تأییدشده در یک سفر (۳ صندلی) */
async function world(passengers = 3) {
  const kit = makeKit();
  const uni = await seedUniversity(kit);
  const driver = await student(kit, uni, "09121110000", "علی رضایی", "400000001");
  const pax = [];
  const NAMES = ["الف", "ب", "پ", "ت", "ث"]; // نام بدون رقم (اعتبارسنجی نام)
  for (let i = 0; i < passengers; i++) pax.push(await student(kit, uni, `0912222000${i}`, `مسافر${NAMES[i]} نمونه`, `40000010${i}`));
  const mod = await loginAs(kit, "09125550000", "moderator");
  const admin = await loginAs(kit, "09126660000", "admin");
  const v = await createVehicle(kit.c, driver.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, driver.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000, notes: "یادداشت خصوصی", pickupDetails: "جلوی در شرقی" });
  if (!r.ok) throw new Error("ride");
  for (const p of pax) {
    const q = await createRequest(kit.c, p.user, r.ride.id, {});
    if (!q.ok) throw new Error("req");
    await decideRequest(kit.c, driver.user, q.request.id, "accept");
  }
  return { kit, uni, driver, pax, mod, admin, vehicleId: v.vehicle.id, rideId: r.ride.id };
}
async function finish(w: Awaited<ReturnType<typeof world>>) {
  w.kit.clock.advance(24 * 3_600_000);
  assert.ok((await completeRide(w.kit.c, w.driver.user.id, w.rideId)).ok);
}
async function reviewAll(w: Awaited<ReturnType<typeof world>>, ratings: number[]) {
  for (const [i, rating] of ratings.entries()) assert.deepEqual(await createReview(w.kit.c, w.pax[i]!.user, w.rideId, { revieweeId: w.driver.user.id, rating, comment: i === 0 ? "راننده‌ی خوش‌برخورد" : undefined }), { ok: true });
}

test("نمایه‌ی راننده: آمار، امتیاز (≥۳ نظر)، سفرهای پیش‌رو؛ بدون داده‌ی خصوصی", async () => {
  const w = await world();
  const { kit } = w;
  await finish(w);
  await reviewAll(w, [5, 4, 5]);
  // سفر پیش‌رو + سفر لغوشده (نباید بیاید)
  const mk = (date: string) => createRide(kit.c, w.driver.user, { vehicleId: w.vehicleId, originLabel: "تهران", destLabel: "مشهد", date, time: "07:30", seats: 2, fareToman: 250000 });
  const open = await mk("2026-11-20");
  const gone = await mk("2026-11-25");
  assert.ok(open.ok && gone.ok);
  if (gone.ok) assert.ok((await cancelRide(kit.c, w.driver.user.id, gone.ride.id, "تغییر برنامه")).ok);

  const d = await getPublicDriverProfile(kit.c, w.driver.user.id);
  assert.ok(d);
  assert.equal(d.firstName, "علی");
  assert.equal(d.verified, true);
  assert.equal(d.university, "دانشگاه تهران");
  assert.equal(d.completedRides, 1);
  assert.deepEqual(d.rating, { count: 3, avg: 4.7 });
  assert.equal(d.reviews.length, 3);
  assert.ok(d.memberSinceYear >= 1404 && d.memberSinceYear <= 1406, String(d.memberSinceYear));
  assert.deepEqual(d.upcoming.map((r) => r.id), [open.ok ? open.ride.id : ""]);
  assert.equal(d.upcoming[0]!.vehicle?.plateLast2, "67");
  assert.ok(d.reviews.some((r) => r.reviewerFirstName === "مسافرالف" && r.comment === "راننده‌ی خوش‌برخورد"));

  // نشت داده‌ی خصوصی: هیچ‌چیز از شماره، نام کامل، شماره‌ی دانشجویی، پلاک کامل، یادداشت و محل دقیق
  const json = JSON.stringify(d);
  const stored = kit.store.users.get(w.driver.user.id)!;
  for (const secret of ["09121110000", "رضایی", "400000001", "345", "12 ب", stored.phoneHash, stored.phoneEnc, "یادداشت خصوصی", "جلوی در شرقی", "studentNumber", "plateEnc"]) assert.ok(!json.includes(secret), `نشت: ${secret}`);
});

test("نمایه‌ی راننده: کمتر از ۳ نظر ⇒ بدون میانگین و بدون نظرهای تکی؛ نظر پنهان‌شده حساب نمی‌شود", async () => {
  const w = await world();
  const { kit } = w;
  await finish(w);
  await reviewAll(w, [5, 1]);
  let d = (await getPublicDriverProfile(kit.c, w.driver.user.id))!;
  assert.deepEqual(d.rating, { count: 2, avg: null });
  assert.deepEqual(d.reviews, []);

  // مسافر سوم هم نظر می‌دهد ⇒ به آستانه می‌رسد
  assert.deepEqual(await createReview(kit.c, w.pax[2]!.user, w.rideId, { revieweeId: w.driver.user.id, rating: 5 }), { ok: true });
  assert.equal(MIN_REVIEWS_FOR_AVERAGE, 3);
  d = (await getPublicDriverProfile(kit.c, w.driver.user.id))!;
  assert.equal(d.rating.count, 3);
  assert.notEqual(d.rating.avg, null);
  assert.equal(d.reviews.length, 3);

  // ناظر یک نظر را پنهان می‌کند ⇒ دوباره زیر آستانه
  const hide = await setReviewVisibility(kit.c, w.mod.user, kit.store.reviews[0]!.id, { status: "hidden", reason: "تست ناظر" });
  assert.equal(hide.ok, true);
  d = (await getPublicDriverProfile(kit.c, w.driver.user.id))!;
  assert.deepEqual(d.rating, { count: 2, avg: null });
  assert.deepEqual(d.reviews, []);
});

test("نمایه‌ی راننده: شناسه‌ی نامعتبر/ناموجود، غیرراننده و حساب تعلیق‌شده ⇒ null (۴۰۴)", async () => {
  const w = await world();
  const { kit } = w;
  for (const bad of ["abc", "", "../x", "00000000-0000-0000-0000-000000000000", "x".repeat(300)]) assert.equal(await getPublicDriverProfile(kit.c, bad), null, bad.slice(0, 12));
  // مسافر معمولی (هرگز سفری ثبت نکرده) راننده حساب نمی‌شود؛ وجودش لو نمی‌رود
  assert.equal(await getPublicDriverProfile(kit.c, w.pax[0]!.user.id), null);
  assert.ok(await getPublicDriverProfile(kit.c, w.driver.user.id));
  const s = await suspendUser(kit.c, w.admin.user, w.driver.user.id, { days: 1, reason: "تست" });
  assert.equal(s.ok, true);
  assert.equal(await getPublicDriverProfile(kit.c, w.driver.user.id), null);
});

test("جزئیات سفر: شناسه‌ی راننده برای پیوند به نمایه می‌آید و همان کاربر است", async () => {
  const w = await world();
  const detail = await getRideDetail(w.kit.c, w.rideId, null);
  assert.equal(detail?.driver.id, w.driver.user.id);
});

test("صفحات اطلاعاتی: وجود، metadata، سروری، لینک فوتر، robots", () => {
  for (const [p, title] of [["app/about/page.tsx", ABOUT.title], ["app/rules/page.tsx", RULES.title], ["app/privacy/page.tsx", PRIVACY.title], ["app/faq/page.tsx", FAQ.title]] as const) {
    assert.ok(existsSync(join(ROOT, p)), p);
    const s = src(p);
    assert.match(s, /export const metadata/, p);
    assert.ok(!/use client/.test(s), `${p}: باید Server Component باشد`);
    assert.ok(title.length > 3);
  }
  const footer = src("components/layout/SiteFooter.tsx");
  for (const href of ["/about", "/rules", "/privacy", "/faq"]) assert.ok(footer.includes(`href="${href}"`), href);
  const robots = src("app/robots.ts");
  for (const p of ["/about", "/rules", "/privacy", "/faq"]) assert.ok(robots.includes(`"${p}"`), p);
  assert.ok(robots.includes('"/drivers"'), "نمایه‌ها ایندکس نشوند");
  assert.ok((PRIVATE_PATH_PREFIXES as readonly string[]).includes("/drivers"));
  for (const doc of [ABOUT, RULES, PRIVACY]) {
    const ids = doc.sections.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, `${doc.title}: id تکراری`);
    for (const s of doc.sections) assert.ok((s.paragraphs?.length ?? 0) + (s.items?.length ?? 0) > 0, s.id);
  }
  assert.ok(FAQ.items.length >= 10 && new Set(FAQ.items.map((i) => i.q)).size === FAQ.items.length);
});

test("صفحه‌ی نمایه: force-dynamic، noindex، گزارش کاربر؛ و جزئیات سفر به نمایه پیوند دارد", () => {
  const page = src("app/drivers/[id]/page.tsx");
  assert.match(page, /dynamic = "force-dynamic"/);
  assert.match(page, /index: false/);
  assert.match(page, /targetType="user"/);
  assert.match(src("app/rides/[id]/page.tsx"), /href=\{`\/drivers\/\$\{ride\.driver\.id\}`\}/);
});

test("هم‌خوانی متن با سیاست‌های واقعی کد: عدد در متن = عدد در ثابت‌ها", () => {
  const p = toPersianDigits;
  const money = (n: number) => p(n.toLocaleString("en-US").replaceAll(",", "٬"));
  const text = JSON.stringify([RULES, PRIVACY, FAQ]);
  const must: Array<[string, string]> = [
    [`${p(REQUEST_POLICY.ttlHours)} ساعت بی‌پاسخ`, "انقضای درخواست"],
    [`حداکثر ${p(REQUEST_POLICY.maxPending)} درخواست`, "سقف درخواست در انتظار"],
    [`حداکثر ${p(REQUEST_POLICY.maxSeatsPerRequest)} صندلی`, "صندلی هر درخواست"],
    [`${p(REQUEST_POLICY.lateCancelHours)} ساعت مانده به حرکت`, "انصراف دیرهنگام"],
    [`تا ${p(REVIEW_POLICY.windowDays)} روز`, "پنجره‌ی نظر"],
    [`حداکثر ${p(REVIEW_POLICY.maxComment)} نویسه`, "طول نظر"],
    [`${p(MIN_REVIEWS_FOR_AVERAGE)} نظر`, "آستانه‌ی میانگین"],
    [`${p(CHAT_POLICY.graceHoursAfterDeparture)} ساعت پس از زمان حرکت`, "مهلت گفتگو"],
    [`حداکثر ${p(CHAT_POLICY.maxBody)} نویسه`, "طول پیام"],
    [`${p(GROUP_POLICY.minSize)} تا ${p(GROUP_POLICY.maxSize)} نفر`, "اندازه‌ی گروه"],
    [`حداکثر ${p(RIDE_POLICY.maxActivePerDriver)} سفر فعال`, "سقف سفر فعال"],
    [`${p(RIDE_POLICY.maxLeadDays)} روز آینده`, "افق ثبت سفر"],
    [`دست‌کم ${p(RIDE_POLICY.minGapMinutes / 60)} ساعت`, "فاصله‌ی دو سفر"],
    [`${money(RIDE_POLICY.minFare)} تا ${money(RIDE_POLICY.maxFare)} تومان`, "بازه‌ی هزینه"],
    [`تا ${p(MODERATION_POLICY.moderatorMaxSuspendDays)} روز`, "تعلیق ناظر"],
    [`تا ${p(MODERATION_POLICY.adminMaxSuspendDays)} روز`, "تعلیق مدیر"],
    [`${p(VERIFICATION_POLICY.retainDaysAfterDecision)} روز پس از تصمیم`, "نگه‌داری تصویر کارت"],
    [`${p(OTP_POLICY.ttlSec / 60)} دقیقه`, "اعتبار کد"],
    [`پس از ${p(OTP_POLICY.maxAttempts)} تلاش`, "تلاش کد"],
  ];
  for (const [phrase, what] of must) assert.ok(text.includes(phrase), `${what}: «${phrase}» در متن نیست یا با کد نمی‌خواند`);
  // نگه‌داری پیام/اعلان: عدد در maintenance.ts همان است که در متن آمده
  const m = src("server/maintenance.ts");
  assert.match(m, /deleteMessagesBefore\(new Date\(now\.getTime\(\) - 180 \* DAY\)\)/);
  assert.match(m, /deleteReadNotificationsBefore\(new Date\(now\.getTime\(\) - 90 \* DAY\)\)/);
  assert.ok(text.includes(`${p(180)} روز`) && text.includes(`${p(90)} روز`));
});

test("متن‌ها: ادعای ایمنی/تأیید اغراق‌آمیز ندارند و محدودیت‌های واقعی را صادقانه می‌گویند", () => {
  const all = JSON.stringify([ABOUT, RULES, PRIVACY, FAQ]);
  assert.ok(ABOUT.sections.some((s) => s.id === "verified" && /سوءپیشینه/.test(JSON.stringify(s))), "تفاوت «تأییدشده» با ضمانت ایمنی باید گفته شود");
  assert.ok(/حذف حساب/.test(JSON.stringify(PRIVACY)) && !/هنوز از داخل پروفایل در دسترس نیست/.test(JSON.stringify(PRIVACY)), "حذف حساب اکنون وجود دارد؛ متن قدیمیِ «در دسترس نیست» نباید بماند");
  for (const bad of ["۱۰۰٪ امن", "کاملاً امن", "ضمانت می‌کنیم", "بدون هیچ ریسک"]) assert.ok(!all.includes(bad), bad);
  assert.ok(!/ساعت‌ونیم|…/.test(all), "متن نیمه‌کاره/خطای ویرایشی");
});
