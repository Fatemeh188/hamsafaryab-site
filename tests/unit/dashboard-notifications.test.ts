import test from "node:test";
import assert from "node:assert/strict";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { cancelRide, completeRide, createRide } from "../../server/rides/service";
import { setSaved } from "../../server/rides/public";
import { createRequest, decideRequest, withdrawRequest } from "../../server/requests/service";
import { decideVerification } from "../../server/users/verification";
import { getDashboard, getHistory } from "../../server/dashboard/service";
import { listMyNotifications, markRead, notify } from "../../server/notifications/service";
import { runCleanup } from "../../server/maintenance";
import * as dashRoute from "../../app/api/dashboard/route";
import * as histRoute from "../../app/api/history/route";
import * as notifRoute from "../../app/api/notifications/route";
import * as readRoute from "../../app/api/notifications/read/route";

const ORIGIN = "http://localhost:3000";
const J = (url: string, method: string, body: unknown, cookie?: string) =>
  new Request(ORIGIN + url, { method, headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });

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
  const v = await createVehicle(kit.c, driver.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, driver.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000 });
  if (!r.ok) throw new Error("ride");
  return { kit, uni, driver, p1, p2, rideId: r.ride.id, vehicleId: v.vehicle.id };
}

test("اعلان‌ها: درخواست → راننده؛ تأیید/رد → مسافر؛ انصراف → راننده؛ فقط گیرنده می‌بیند", async () => {
  const { kit, driver, p1, p2, rideId } = await world();
  const a = await createRequest(kit.c, p1.user, rideId, {});
  const b = await createRequest(kit.c, p2.user, rideId, {});
  if (!a.ok || !b.ok) throw new Error("setup");

  const d1 = await listMyNotifications(kit.c, driver.user.id);
  assert.equal(d1.unread, 2);
  assert.equal(d1.notifications[0]!.kind, "request_received");
  assert.match(d1.notifications.map((n) => n.text).join("|"), /سارا.*سمنان ← تهران/);
  assert.equal(d1.notifications[0]!.href, `/rides/${rideId}`);
  assert.equal((await listMyNotifications(kit.c, p1.user.id)).unread, 0); // درخواست‌دهنده اعلان خودش را نمی‌گیرد

  await decideRequest(kit.c, driver.user, a.request.id, "accept");
  await decideRequest(kit.c, driver.user, b.request.id, "reject");
  assert.equal((await listMyNotifications(kit.c, p1.user.id)).notifications[0]!.kind, "request_accepted");
  const rej = await listMyNotifications(kit.c, p2.user.id);
  assert.equal(rej.notifications[0]!.kind, "request_rejected");
  assert.equal(rej.notifications[0]!.href, "/requests");

  await withdrawRequest(kit.c, p1.user, a.request.id);
  const d2 = await listMyNotifications(kit.c, driver.user.id);
  assert.equal(d2.notifications[0]!.kind, "request_withdrawn");
  // ناموفق (رد دوباره) اعلان تازه نمی‌سازد
  const n = kit.store.notifications.length;
  assert.equal((await decideRequest(kit.c, driver.user, b.request.id, "reject")).ok, false);
  assert.equal(kit.store.notifications.length, n);
  // هیچ اعلانی موبایل/نام کامل/شماره دانشجویی ندارد
  const dump = JSON.stringify(kit.store.notifications);
  for (const secret of ["09122220000", "400000002", "احمدی", "رضایی"]) assert.equal(dump.includes(secret), false, secret);
});

test("اعلان: لغو سفر به همه‌ی درخواست‌دهندگان فعال؛ احراز تأیید/رد", async () => {
  const { kit, driver, p1, p2, rideId } = await world();
  const a = await createRequest(kit.c, p1.user, rideId, {});
  await createRequest(kit.c, p2.user, rideId, {});
  if (!a.ok) throw new Error("setup");
  await decideRequest(kit.c, driver.user, a.request.id, "accept");
  await withdrawRequest(kit.c, p2.user, [...kit.store.requests.values()].find((q) => q.passengerId === p2.user.id)!.id); // pending منصرف شد
  await cancelRide(kit.c, driver.user.id, rideId, "کار پیش آمد");
  assert.equal((await listMyNotifications(kit.c, p1.user.id)).notifications.some((n) => n.kind === "ride_cancelled"), true);
  assert.equal((await listMyNotifications(kit.c, p2.user.id)).notifications.some((n) => n.kind === "ride_cancelled"), false); // منصرف‌شده نه

  // احراز
  const mod = await loginAs(kit, "09124440000", "moderator");
  const sid = "00000000-0000-7000-8000-0000000000aa";
  kit.store.submissions.set(sid, { id: sid, userId: p2.user.id, status: "pending", reviewerId: null, reason: null, submittedAt: kit.c.now(), reviewedAt: null } as never);
  assert.equal((await decideVerification(kit.c, mod.user, sid, "reject", "عکس ناخوانا")).ok, true);
  const n = (await listMyNotifications(kit.c, p2.user.id)).notifications[0]!;
  assert.equal(n.kind, "verification_rejected");
  assert.equal(n.href, "/verification");
  assert.equal(n.text.includes("ناخوانا"), false); // دلیل در اعلان نمی‌آید؛ در صفحه‌ی احراز دیده می‌شود
});

test("اعلان: خطای ذخیره‌سازی عمل اصلی را خراب نمی‌کند؛ داده کوتاه می‌شود", async () => {
  const { kit, driver, p1, rideId } = await world();
  kit.store.createNotification = async () => { throw new Error("db down"); };
  const r = await createRequest(kit.c, p1.user, rideId, {});
  assert.equal(r.ok, true); // درخواست ثبت شد با وجود شکست اعلان
  assert.ok(kit.logs.some((l) => l.includes("notification.create_failed")));
  void driver;
  const k2 = makeKit();
  await notify(k2.c, "u1", "request_received", { route: "x".repeat(500) });
  assert.equal(k2.store.notifications[0]!.data.route!.length, 120);
});

test("خواندن اعلان: فقط مال خودم؛ شناسه‌ی دیگران بی‌اثر؛ ورودی نامعتبر ۴۰۰", async () => {
  const { kit, driver, p1, p2, rideId } = await world();
  await createRequest(kit.c, p1.user, rideId, {});
  await createRequest(kit.c, p2.user, rideId, {});
  const dn = kit.store.notifications.filter((n) => n.userId === driver.user.id);
  assert.equal(dn.length, 2);

  // مهاجم با شناسه‌ی اعلان راننده
  assert.deepEqual(await markRead(kit.c, p1.user.id, dn.map((n) => n.id)), { ok: true, marked: 0 });
  assert.equal(await kit.c.store.countUnreadNotifications(driver.user.id), 2);
  assert.equal((await markRead(kit.c, p1.user.id, "all")).ok, true);
  assert.equal(await kit.c.store.countUnreadNotifications(driver.user.id), 2); // «all» فقط برای خودش

  assert.deepEqual(await markRead(kit.c, driver.user.id, [dn[0]!.id]), { ok: true, marked: 1 });
  assert.equal(await kit.c.store.countUnreadNotifications(driver.user.id), 1);
  for (const bad of [undefined, null, 5, "x", ["not-uuid"], Array(101).fill(dn[0]!.id), {}]) assert.equal((await markRead(kit.c, driver.user.id, bad)).ok, false, JSON.stringify(bad)?.slice(0, 20));
  assert.deepEqual(await markRead(kit.c, driver.user.id, "all"), { ok: true, marked: 1 });

  // HTTP
  assert.equal((await notifRoute.GET(new Request(ORIGIN + "/api/notifications"))).status, 401);
  assert.equal((await readRoute.POST(J("/api/notifications/read", "POST", { ids: "all" }))).status, 401);
  assert.equal((await readRoute.POST(J("/api/notifications/read", "POST", { ids: [1] }, driver.cookie))).status, 400);
  const res = await (await notifRoute.GET(new Request(ORIGIN + "/api/notifications", { headers: { cookie: driver.cookie } }))).json();
  assert.equal(res.unread, 0);
  assert.equal(res.notifications.length, 2);
  assert.equal(JSON.stringify(res).includes("userId"), false);
});

test("پاک‌سازی: اعلان‌های خوانده‌شده‌ی قدیمی حذف؛ خوانده‌نشده‌ها می‌مانند", async () => {
  const { kit, driver, p1, rideId } = await world();
  await createRequest(kit.c, p1.user, rideId, {});
  await notify(kit.c, driver.user.id, "request_received", { route: "x" });
  await markRead(kit.c, driver.user.id, [kit.store.notifications[0]!.id]);
  kit.clock.advance(91 * 86_400_000);
  const r = await runCleanup(kit.c);
  assert.equal(r.notifications, 1);
  assert.equal(kit.store.notifications.length, 1);
});

test("داشبورد: فقط داده‌ی خود کاربر؛ آمار، سفرهای آینده، ذخیره‌ها، حالت خالی", async () => {
  const { kit, driver, p1, p2, rideId } = await world();
  // حالت خالی
  const empty = await getDashboard(kit.c, p2.user.id);
  assert.deepEqual(empty.stats, { upcomingAsDriver: 0, completedAsDriver: 0, pendingReceived: 0, myPending: 0, upcomingAsPassenger: 0, saved: 0 });
  assert.deepEqual([empty.driverRides, empty.trips, empty.saved, empty.myRequests, empty.receivedRequests], [[], [], [], [], []]);

  const a = await createRequest(kit.c, p1.user, rideId, { seats: 2 });
  await createRequest(kit.c, p2.user, rideId, {});
  if (!a.ok) throw new Error("setup");
  await setSaved(kit.c, p2.user, rideId, true);

  const d = await getDashboard(kit.c, driver.user.id);
  assert.equal(d.stats.upcomingAsDriver, 1);
  assert.equal(d.stats.pendingReceived, 2);
  assert.deepEqual(d.receivedRequests.map((r) => r.passengerFirstName).sort(), ["رضا", "سارا"]);
  assert.equal(d.stats.saved, 0);
  assert.equal(d.driverRides[0]!.id, rideId);

  const dp2 = await getDashboard(kit.c, p2.user.id);
  assert.equal(dp2.stats.myPending, 1);
  assert.equal(dp2.stats.saved, 1);
  assert.equal(dp2.saved[0]!.id, rideId);
  assert.equal(dp2.driverRides.length, 0);
  assert.equal(dp2.receivedRequests.length, 0); // درخواست‌های دیگران را نمی‌بیند
  assert.equal(JSON.stringify(dp2).includes("سارا"), false);

  await decideRequest(kit.c, driver.user, a.request.id, "accept");
  const dp1 = await getDashboard(kit.c, p1.user.id);
  assert.equal(dp1.stats.upcomingAsPassenger, 1);
  assert.equal(dp1.trips[0]!.ride.id, rideId);
  assert.equal(dp1.notifications.unread, 1);

  // سفر لغو ⇒ از ذخیره‌ها/سفرهای آینده بیرون می‌رود
  await cancelRide(kit.c, driver.user.id, rideId, "");
  assert.equal((await getDashboard(kit.c, p2.user.id)).saved.length, 0);
  assert.equal((await getDashboard(kit.c, p1.user.id)).trips.length, 0);
  assert.equal((await getDashboard(kit.c, driver.user.id)).stats.upcomingAsDriver, 0);
});

test("تاریخچه: راننده و مسافر پس از پایان سفر؛ بدون نشت به دیگران", async () => {
  const { kit, driver, p1, p2, rideId } = await world();
  const a = await createRequest(kit.c, p1.user, rideId, {});
  if (!a.ok) throw new Error("setup");
  await decideRequest(kit.c, driver.user, a.request.id, "accept");
  assert.equal((await getHistory(kit.c, driver.user.id)).drove.length, 0); // هنوز آغاز نشده
  kit.clock.advance(2 * 86_400_000);
  await completeRide(kit.c, driver.user.id, rideId);
  const hd = await getHistory(kit.c, driver.user.id);
  assert.equal(hd.drove[0]!.status, "completed");
  const hp = await getHistory(kit.c, p1.user.id);
  assert.equal(hp.rode[0]!.ride.id, rideId);
  assert.equal(hp.drove.length, 0);
  const h2 = await getHistory(kit.c, p2.user.id);
  assert.deepEqual([h2.drove.length, h2.rode.length], [0, 0]);
  assert.equal((await getDashboard(kit.c, driver.user.id)).stats.completedAsDriver, 1);
  assert.equal(JSON.stringify(hp).includes("09121110000"), false);

  assert.equal((await dashRoute.GET(new Request(ORIGIN + "/api/dashboard"))).status, 401);
  assert.equal((await histRoute.GET(new Request(ORIGIN + "/api/history"))).status, 401);
  const dj = await (await dashRoute.GET(new Request(ORIGIN + "/api/dashboard", { headers: { cookie: p1.cookie } }))).json();
  assert.equal(dj.stats.upcomingAsDriver, 0);
});
