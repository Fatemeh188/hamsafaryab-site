import test from "node:test";
import assert from "node:assert/strict";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { completeRide, createRide } from "../../server/rides/service";
import { getRideDetail } from "../../server/rides/public";
import { createRequest, decideRequest } from "../../server/requests/service";
import { createGroup, decideMember, joinGroup } from "../../server/groups/service";
import { createReview, getRating, listReviewables, REVIEW_POLICY } from "../../server/reviews/service";
import { createReport, REPORT_POLICY } from "../../server/reports/service";
import { adminCounts, decideReport, listAuditLogs, listReportsForStaff, listVerificationQueue, reinstateUser, setReviewVisibility, suspendUser } from "../../server/admin/service";
import { authenticate } from "../../server/auth/session";
import { listMyNotifications } from "../../server/notifications/service";
import { runCleanup } from "../../server/maintenance";
import * as reviewsRoute from "../../app/api/rides/[id]/reviews/route";
import * as adminReports from "../../app/api/admin/reports/route";
import * as adminReport from "../../app/api/admin/reports/[id]/route";
import * as adminSuspend from "../../app/api/admin/users/[id]/suspend/route";
import * as adminAudit from "../../app/api/admin/audit-logs/route";
import * as adminQueue from "../../app/api/admin/verifications/route";
import * as adminDecide from "../../app/api/admin/verifications/[id]/route";
import * as adminDoc from "../../app/api/admin/documents/[id]/route";
import * as adminReview from "../../app/api/admin/reviews/[id]/route";

const ORIGIN = "http://localhost:3000";
const J = (url: string, method: string, body: unknown, cookie?: string) =>
  new Request(ORIGIN + url, { method, headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const P = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

async function student(kit: TestKit, uni: string, phone: string, name: string, num: string) {
  const w = await loginAs(kit, phone);
  await updateMe(kit.c, w.user.id, { displayName: name, universityId: uni, fieldOfStudy: "مهندسی", studentNumber: num });
  kit.store.profiles.get(w.user.id)!.verificationState = "approved";
  return w;
}

async function world() {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const driver = await student(kit, uni, "09121110000", "علی رضایی", "400000001");
  const p1 = await student(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const p2 = await student(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const out = await student(kit, uni, "09124440000", "نگار حسینی", "400000004");
  const mod = await loginAs(kit, "09125550000", "moderator");
  const admin = await loginAs(kit, "09126660000", "admin");
  const v = await createVehicle(kit.c, driver.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, driver.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000 });
  if (!r.ok) throw new Error("ride");
  const a = await createRequest(kit.c, p1.user, r.ride.id, {});
  const b = await createRequest(kit.c, p2.user, r.ride.id, {});
  if (!a.ok || !b.ok) throw new Error("req");
  await decideRequest(kit.c, driver.user, a.request.id, "accept");
  await decideRequest(kit.c, driver.user, b.request.id, "accept");
  return { kit, uni, driver, p1, p2, out, mod, admin, rideId: r.ride.id };
}
/** سفر را پایان‌یافته می‌کند (۲۴ ساعت جلو) */
async function finish(w: Awaited<ReturnType<typeof world>>) {
  w.kit.clock.advance(24 * 3_600_000);
  const r = await completeRide(w.kit.c, w.driver.user.id, w.rideId);
  assert.ok(r.ok);
}

test("نظر: تا سفر پایان نیافته ۴۰۴؛ پس از آن مسافر→راننده و راننده→مسافر؛ مسافر≠مسافر؛ بیگانه ۴۰۴", async () => {
  const w = await world();
  const { kit } = w;
  assert.equal(await listReviewables(kit.c, w.p1.user, w.rideId), null);
  assert.deepEqual(await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: w.driver.user.id, rating: 5 }), { ok: false, code: "NOT_FOUND" });
  await finish(w);

  const mine = await listReviewables(kit.c, w.p1.user, w.rideId);
  assert.deepEqual(mine?.targets.map((t) => [t.userId, t.role]), [[w.driver.user.id, "driver"]]); // فقط راننده
  const drv = await listReviewables(kit.c, w.driver.user, w.rideId);
  assert.equal(drv?.targets.length, 2);
  assert.equal(await listReviewables(kit.c, w.out.user, w.rideId), null);

  assert.deepEqual(await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: w.p2.user.id, rating: 5 }), { ok: false, code: "NOT_FOUND" }); // مسافر دیگر
  assert.deepEqual(await createReview(kit.c, w.out.user, w.rideId, { revieweeId: w.driver.user.id, rating: 5 }), { ok: false, code: "NOT_FOUND" });
  assert.deepEqual(await createReview(kit.c, w.driver.user, w.rideId, { revieweeId: w.out.user.id, rating: 5 }), { ok: false, code: "NOT_FOUND" });
  assert.deepEqual(await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: w.p1.user.id, rating: 5 }), { ok: false, code: "NOT_FOUND" });

  assert.deepEqual(await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: w.driver.user.id, rating: 5, comment: "عالی بود" }), { ok: true });
  assert.deepEqual(await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: w.driver.user.id, rating: 1 }), { ok: false, code: "DUPLICATE" });
  assert.equal((await listReviewables(kit.c, w.p1.user, w.rideId))?.targets[0]?.reviewed, true);
  assert.deepEqual(await createReview(kit.c, w.driver.user, w.rideId, { revieweeId: w.p1.user.id, rating: 4 }), { ok: true });
});

test("نظر: اعتبارسنجی، پنجره‌ی ۱۴ روز، اعلان بدون هویت، میانگین فقط با ≥۳ نظر", async () => {
  const w = await world();
  const { kit } = w;
  await finish(w);
  const to = w.driver.user.id;
  for (const rating of [0, 6, 2.5, "x", null, undefined, 1e9]) {
    const r = await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: to, rating });
    assert.equal(r.ok, false, String(rating));
  }
  for (const comment of ["تماس 09123456789", "t.me/abc", "@id_me", "x".repeat(REVIEW_POLICY.maxComment + 1)]) {
    const r = await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: to, rating: 3, comment });
    assert.deepEqual(r.ok ? null : r.code, "VALIDATION", comment.slice(0, 12));
  }
  assert.equal((await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: to, rating: "4", comment: "خوب" })).ok, true);

  const n = (await listMyNotifications(kit.c, to)).notifications[0]!;
  assert.equal(n.kind, "review_received");
  assert.ok(!n.text.includes("سارا") && !n.text.includes("خوب"));

  let rt = await getRating(kit.c, to);
  assert.equal(rt.count, 1);
  assert.equal(rt.avg, null); // کمتر از ۳ نظر
  assert.equal((await getRideDetail(kit.c, w.rideId, w.p1.user))?.driver.rating.avg, null);
  assert.equal((await createReview(kit.c, w.p2.user, w.rideId, { revieweeId: to, rating: 5 })).ok, true);
  const third = await student(kit, w.uni, "09127770000", "مینا", "400000007");
  void third; // نظر سوم از سفر دیگری می‌آید؛ مستقیم در store
  await kit.c.store.createReview({ id: "0190a2b4-7c3d-7e11-9a2f-1b2c3d4e5f61", rideId: w.rideId, reviewerId: third.user.id, revieweeId: to, rating: 3, comment: null, status: "visible", createdAt: kit.c.now() });
  rt = await getRating(kit.c, to);
  assert.equal(rt.count, 3);
  assert.equal(rt.avg, 4); // (4+5+3)/3
  assert.equal(rt.recent[0]?.reviewerFirstName !== undefined, true);

  // پس از ۱۴ روز بسته می‌شود
  kit.clock.advance(15 * 86_400_000);
  assert.equal(await listReviewables(kit.c, w.driver.user, w.rideId), null);
});

test("نظر HTTP: ۴۰۱ بدون ورود، CSRF، ورودی مخرب ۴۰۰، ۴۰۴ برای غیرشرکت‌کننده", async () => {
  const w = await world();
  await finish(w);
  const url = `/api/rides/${w.rideId}/reviews`;
  const body = { revieweeId: w.driver.user.id, rating: 5 };
  assert.equal((await reviewsRoute.POST(J(url, "POST", body), P({ id: w.rideId }))).status, 401);
  const evil = new Request(ORIGIN + url, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", cookie: w.p1.cookie }, body: JSON.stringify(body) });
  assert.equal((await reviewsRoute.POST(evil, P({ id: w.rideId }))).status, 403);
  assert.equal((await reviewsRoute.POST(J(url, "POST", { ...body, rating: "DROP" }, w.p1.cookie), P({ id: w.rideId }))).status, 400);
  assert.equal((await reviewsRoute.POST(J(url, "POST", body, w.out.cookie), P({ id: w.rideId }))).status, 404);
  assert.equal((await reviewsRoute.POST(J(url, "POST", body, w.p1.cookie), P({ id: w.rideId }))).status, 201);
  assert.equal((await reviewsRoute.POST(J(url, "POST", body, w.p1.cookie), P({ id: w.rideId }))).status, 409);
  assert.equal((await reviewsRoute.GET(J(url, "GET", undefined, w.out.cookie), P({ id: w.rideId }))).status, 404);
});

test("گزارش: اعتبارسنجی، هدف‌ها، تکراری، خودگزارشی، سقف روزانه، بیگانه نمی‌تواند کاربر را حدس بزند", async () => {
  const w = await world();
  const { kit } = w;
  const good = { targetType: "ride", targetId: w.rideId, category: "spam", description: "این سفر مشکوک به اسپم است" };
  for (const bad of [{}, { ...good, targetType: "x" }, { ...good, targetId: "nope" }, { ...good, category: "zzz" }, { ...good, description: "کوتاه" }, { ...good, description: "x".repeat(REPORT_POLICY.maxDesc + 1) }]) {
    assert.equal((await createReport(kit.c, w.p1.user, bad)).ok, false);
  }
  assert.deepEqual(await createReport(kit.c, w.p1.user, { ...good, targetId: "0190a2b4-7c3d-7e11-9a2f-1b2c3d4e5f99" }), { ok: false, code: "NOT_FOUND" });
  assert.deepEqual(await createReport(kit.c, w.driver.user, good), { ok: false, code: "SELF" });
  assert.deepEqual(await createReport(kit.c, w.p1.user, good), { ok: true });
  assert.deepEqual(await createReport(kit.c, w.p1.user, good), { ok: false, code: "DUPLICATE" });

  // کاربر: فقط همسفر. بیگانه نمی‌تواند با حدس شناسه گزارش دهد (و وجود کاربر فاش نمی‌شود)
  const u = (id: string) => ({ targetType: "user", targetId: id, category: "harassment", description: "رفتار نامناسب در مسیر" });
  assert.deepEqual(await createReport(kit.c, w.out.user, u(w.driver.user.id)), { ok: false, code: "NOT_FOUND" });
  assert.deepEqual(await createReport(kit.c, w.p1.user, u(w.driver.user.id)), { ok: true });
  assert.deepEqual(await createReport(kit.c, w.driver.user, u(w.p2.user.id)), { ok: true });
  assert.deepEqual(await createReport(kit.c, w.p1.user, u(w.p1.user.id)), { ok: false, code: "NOT_FOUND" });

  // همگروهی‌ها
  const g = await createGroup(kit.c, w.p1.user, { originLabel: "دانشگاه سمنان", destLabel: "میدان آزادی", date: "2026-11-10", time: "10:00", targetSize: 3 });
  if (!g.ok) throw new Error("g");
  await joinGroup(kit.c, w.out.user, g.value.id);
  await decideMember(kit.c, w.p1.user, g.value.id, w.out.user.id, "accept");
  assert.deepEqual(await createReport(kit.c, w.out.user, u(w.p1.user.id)), { ok: true });
  assert.deepEqual(await createReport(kit.c, w.out.user, { targetType: "group", targetId: g.value.id, category: "other", description: "گروه مشکوک است" }), { ok: true });

  // سقف روزانه
  const spam = await student(kit, w.uni, "09128880000", "امیر", "400000008");
  let limited = 0;
  for (let i = 0; i < REPORT_POLICY.perDay + 3; i++) {
    const r = await createReport(kit.c, spam.user, { targetType: "ride", targetId: w.rideId, category: "spam", description: `گزارش شماره ${i} برای تست` });
    if (!r.ok && r.code === "RATE_LIMITED") limited++;
  }
  assert.ok(limited >= 1);
});

test("گزارش نظر: فقط کسی که درباره‌اش نوشته‌اند؛ ناظر نظر را پنهان می‌کند و میانگین عوض می‌شود (با ممیزی)", async () => {
  const w = await world();
  const { kit } = w;
  await finish(w);
  await createReview(kit.c, w.p1.user, w.rideId, { revieweeId: w.driver.user.id, rating: 1, comment: "بد" });
  const rv = (await kit.c.store.listReviewsAbout(w.driver.user.id, true, 5))[0]!;
  const body = { targetType: "review", targetId: rv.id, category: "harassment", description: "این نظر بی‌اساس و توهین‌آمیز است" };
  assert.deepEqual(await createReport(kit.c, w.p2.user, body), { ok: false, code: "NOT_FOUND" });
  assert.deepEqual(await createReport(kit.c, w.driver.user, body), { ok: true });

  const list = await listReportsForStaff(kit.c, w.mod.user, "open");
  assert.ok(list.ok && list.value.length === 1 && list.value[0]!.target.type === "review" && list.value[0]!.reporterFirstName === "علی");
  assert.deepEqual(await setReviewVisibility(kit.c, w.mod.user, rv.id, { status: "hidden" }), { ok: false, code: "VALIDATION", fields: { reason: "دلیل (حداقل ۳ نویسه) الزامی است" } });
  assert.equal((await setReviewVisibility(kit.c, w.mod.user, rv.id, { status: "hidden", reason: "توهین" })).ok, true);
  assert.equal((await getRating(kit.c, w.driver.user.id)).count, 0);
  assert.equal((await getRating(kit.c, w.driver.user.id)).recent.length, 0);
  assert.equal(kit.store.audit.filter((a) => a.action === "review.hidden").length, 1);
  assert.equal((await setReviewVisibility(kit.c, w.p1.user, rv.id, { status: "visible", reason: "هک" })).ok, false);
});

test("پنل ادمین: غیر staff در همه‌ی مسیرها ۴۰۴ (دانشجو، بدون ورود ۴۰۱)", async () => {
  const w = await world();
  const id = w.rideId;
  const calls: Array<[string, () => Promise<Response>]> = [
    ["reports", () => adminReports.GET(J("/api/admin/reports", "GET", undefined, w.p1.cookie))],
    ["report", () => adminReport.PATCH(J(`/api/admin/reports/${id}`, "PATCH", { status: "resolved", notes: "abc" }, w.p1.cookie), P({ id }))],
    ["suspend", () => adminSuspend.POST(J(`/api/admin/users/${w.p2.user.id}/suspend`, "POST", { days: 1, reason: "abc" }, w.p1.cookie), P({ id: w.p2.user.id }))],
    ["audit", () => adminAudit.GET(J("/api/admin/audit-logs", "GET", undefined, w.p1.cookie))],
    ["queue", () => adminQueue.GET(J("/api/admin/verifications", "GET", undefined, w.p1.cookie))],
    ["decide", () => adminDecide.POST(J(`/api/admin/verifications/${id}`, "POST", { decision: "approve" }, w.p1.cookie), P({ id }))],
    ["doc", () => adminDoc.GET(J(`/api/admin/documents/${id}`, "GET", undefined, w.p1.cookie), P({ id }))],
    ["review", () => adminReview.PATCH(J(`/api/admin/reviews/${id}`, "PATCH", { status: "hidden", reason: "abc" }, w.p1.cookie), P({ id }))],
  ];
  for (const [name, call] of calls) assert.equal((await call()).status, 404, name);
  assert.equal((await adminReports.GET(J("/api/admin/reports", "GET", undefined))).status, 401);
  assert.equal((await adminAudit.GET(J("/api/admin/audit-logs", "GET", undefined, w.mod.cookie))).status, 404); // ناظر لاگ را نمی‌بیند
  assert.equal((await adminAudit.GET(J("/api/admin/audit-logs", "GET", undefined, w.admin.cookie))).status, 200);
  assert.equal((await adminReports.GET(J("/api/admin/reports", "GET", undefined, w.mod.cookie))).status, 200);
  // staff تعلیق‌شده دیگر staff نیست
  await kit_suspendSelf(w);
});
async function kit_suspendSelf(w: Awaited<ReturnType<typeof world>>) {
  w.kit.store.users.get(w.mod.user.id)!.status = "suspended";
  assert.equal((await listReportsForStaff(w.kit.c, w.kit.store.users.get(w.mod.user.id)!, "open")).ok, false);
}

test("رسیدگی گزارش: یادداشت الزامی، انتقال وضعیت معتبر، ممیزی، اعلان به گزارش‌دهنده", async () => {
  const w = await world();
  const { kit } = w;
  await createReport(kit.c, w.p1.user, { targetType: "ride", targetId: w.rideId, category: "unsafe", description: "رانندگی خطرناک داشت" });
  const id = (await kit.c.store.listReports(null, 5))[0]!.id;

  assert.equal((await decideReport(kit.c, w.p1.user, id, { status: "resolved", notes: "xxx" })).ok, false);
  assert.deepEqual(await decideReport(kit.c, w.mod.user, id, { status: "resolved" }), { ok: false, code: "VALIDATION", fields: { notes: "یادداشت رسیدگی (3 تا 500 نویسه) الزامی است" } });
  assert.deepEqual(await decideReport(kit.c, w.mod.user, id, { status: "hacked", notes: "xxx" }), { ok: false, code: "VALIDATION", fields: { status: "وضعیت نامعتبر است" } });
  assert.equal((await decideReport(kit.c, w.mod.user, id, { status: "in_review" })).ok, true);
  assert.deepEqual(await decideReport(kit.c, w.mod.user, id, { status: "in_review" }), { ok: false, code: "CONFLICT" });
  const done = await decideReport(kit.c, w.mod.user, id, { status: "resolved", notes: "هشدار داده شد" });
  assert.ok(done.ok);
  assert.deepEqual(await decideReport(kit.c, w.mod.user, id, { status: "dismissed", notes: "دوباره" }), { ok: false, code: "CONFLICT" });
  assert.deepEqual(await decideReport(kit.c, w.mod.user, "0190a2b4-7c3d-7e11-9a2f-1b2c3d4e5f99", { status: "dismissed", notes: "abc" }), { ok: false, code: "NOT_FOUND" });

  assert.deepEqual(kit.store.audit.filter((a) => a.action.startsWith("report.")).map((a) => a.action), ["report.in_review", "report.resolved"]);
  assert.equal((await listMyNotifications(kit.c, w.p1.user.id)).notifications.some((n) => n.kind === "report_resolved"), true);
  // دوباره می‌شود گزارش داد
  assert.deepEqual(await createReport(kit.c, w.p1.user, { targetType: "ride", targetId: w.rideId, category: "unsafe", description: "دوباره رانندگی خطرناک" }), { ok: true });
  const cnt = await adminCounts(kit.c, w.mod.user);
  assert.ok(cnt.ok && cnt.value.openReports === 1);
});

test("تعلیق: سقف ۷ روز برای ناظر؛ ادمین دائمی؛ staff را فقط ادمین؛ نشست‌ها قطع؛ کرون تعلیق موقت را برمی‌دارد؛ بازگردانی فقط ادمین", async () => {
  const w = await world();
  const { kit } = w;
  const tok = (cookie: string) => decodeURIComponent(cookie.split("=")[1]!.split(";")[0]!);
  assert.ok(await authenticate(kit.c, tok(w.p2.cookie)));

  assert.equal((await suspendUser(kit.c, w.mod.user, w.p2.user.id, { days: 8, reason: "تخلف" })).ok, false);
  assert.equal((await suspendUser(kit.c, w.mod.user, w.p2.user.id, { days: 0, reason: "تخلف" })).ok, false); // دائمی فقط ادمین
  assert.equal((await suspendUser(kit.c, w.mod.user, w.p2.user.id, { days: 3 })).ok, false); // دلیل الزامی
  for (const target of [w.admin.user.id, w.mod.user.id]) assert.deepEqual(await suspendUser(kit.c, w.mod.user, target, { days: 1, reason: "تلاش" }), { ok: false, code: "FORBIDDEN" });
  assert.deepEqual(await suspendUser(kit.c, w.admin.user, w.admin.user.id, { days: 1, reason: "خودم" }), { ok: false, code: "FORBIDDEN" });
  assert.equal((await suspendUser(kit.c, w.p1.user, w.p2.user.id, { days: 1, reason: "هک" })).ok, false);

  assert.equal((await suspendUser(kit.c, w.mod.user, w.p2.user.id, { days: 3, reason: "مزاحمت" })).ok, true);
  assert.equal(await authenticate(kit.c, tok(w.p2.cookie)), null); // نشست قطع شد
  assert.equal(kit.store.users.get(w.p2.user.id)!.status, "suspended");
  assert.equal((await createRequest(kit.c, w.p2.user, w.rideId, {})).ok, false);

  kit.clock.advance(4 * 86_400_000);
  assert.equal((await runCleanup(kit.c)).suspensionsLifted, 1);
  assert.equal(kit.store.users.get(w.p2.user.id)!.status, "active");

  assert.equal((await suspendUser(kit.c, w.admin.user, w.p1.user.id, { days: 0, reason: "کلاهبرداری" })).ok, true);
  kit.clock.advance(400 * 86_400_000);
  assert.equal((await runCleanup(kit.c)).suspensionsLifted, 0); // دائمی
  assert.equal((await reinstateUser(kit.c, w.mod.user, w.p1.user.id, { reason: "اشتباه" })).ok, false);
  assert.equal((await reinstateUser(kit.c, w.admin.user, w.p1.user.id, {})).ok, false);
  assert.equal((await reinstateUser(kit.c, w.admin.user, w.p1.user.id, { reason: "اعتراض پذیرفته شد" })).ok, true);
  assert.equal(kit.store.users.get(w.p1.user.id)!.status, "active");
  assert.deepEqual(await reinstateUser(kit.c, w.admin.user, w.p1.user.id, { reason: "دوباره" }), { ok: false, code: "CONFLICT" });

  assert.deepEqual(kit.store.audit.filter((a) => a.action.startsWith("user.")).map((a) => a.action), ["user.suspend", "user.suspend", "user.reinstate"]);
});

test("هر اقدام ادمین ممیزی دارد؛ لاگ شامل before/after نیست؛ فقط ادمین می‌بیند", async () => {
  const w = await world();
  const { kit } = w;
  await createReport(kit.c, w.p1.user, { targetType: "ride", targetId: w.rideId, category: "spam", description: "اسپم است قطعاً" });
  const id = (await kit.c.store.listReports(null, 5))[0]!.id;
  await decideReport(kit.c, w.mod.user, id, { status: "dismissed", notes: "بی‌مورد" });
  await suspendUser(kit.c, w.admin.user, w.p2.user.id, { days: 2, reason: "آزمون" });
  const logs = await listAuditLogs(kit.c, w.admin.user);
  assert.ok(logs.ok);
  if (logs.ok) {
    assert.deepEqual(logs.value.map((l) => l.action), ["user.suspend", "report.dismissed"]);
    assert.ok(logs.value.every((l) => !("before" in l) && !("after" in l)));
    assert.ok(logs.value.every((l) => l.actorFirstName.length > 0));
  }
  assert.equal((await listAuditLogs(kit.c, w.mod.user)).ok, false);
  const res = await adminAudit.GET(J("/api/admin/audit-logs", "GET", undefined, w.admin.cookie));
  const txt = JSON.stringify(await res.json());
  assert.ok(!txt.includes("0912") && !txt.includes("phone"));
});

test("صف احراز: فقط staff؛ شماره دانشجویی/موبایل در پاسخ نیست؛ تصمیم ناظر اعمال می‌شود", async () => {
  const w = await world();
  const { kit } = w;
  assert.equal((await listVerificationQueue(kit.c, w.p1.user)).ok, false);
  const q = await listVerificationQueue(kit.c, w.mod.user);
  assert.ok(q.ok);
  const txt = JSON.stringify(q);
  assert.ok(!txt.includes("40000000") && !txt.includes("0912"));
  assert.equal((await adminDecide.POST(J("/api/admin/verifications/x", "POST", { decision: "approve" }, w.mod.cookie), P({ id: "x" }))).status, 404);
  assert.equal((await adminDecide.POST(J("/api/admin/verifications/x", "POST", { decision: "bad" }, w.mod.cookie), P({ id: "x" }))).status, 400);
});
