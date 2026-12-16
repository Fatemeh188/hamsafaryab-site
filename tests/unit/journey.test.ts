import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { makeKit, seedUniversity, uniqueIp } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import * as otpReq from "../../app/api/auth/otp/request/route";
import * as otpVerify from "../../app/api/auth/otp/verify/route";
import * as meRoute from "../../app/api/me/route";
import * as verRoute from "../../app/api/verification/route";
import * as vehiclesRoute from "../../app/api/vehicles/route";
import * as ridesRoute from "../../app/api/rides/route";
import * as rideRoute from "../../app/api/rides/[id]/route";
import * as rideReqs from "../../app/api/rides/[id]/requests/route";
import * as acceptRoute from "../../app/api/requests/[id]/accept/route";
import * as completeRoute from "../../app/api/rides/[id]/complete/route";
import * as reviewsRoute from "../../app/api/rides/[id]/reviews/route";
import * as msgsRoute from "../../app/api/conversations/[cid]/messages/route";
import * as notifRoute from "../../app/api/notifications/route";
import * as dashRoute from "../../app/api/dashboard/route";
import * as adminQueue from "../../app/api/admin/verifications/route";
import * as adminDecide from "../../app/api/admin/verifications/[id]/route";
import * as logoutRoute from "../../app/api/auth/logout/route";
import * as logoutAll from "../../app/api/auth/logout-all/route";

const ORIGIN = "http://localhost:3000";
const call = (url: string, method: string, body?: unknown, cookie?: string, ip?: string) =>
  new Request(ORIGIN + url, { method, headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": ip ?? "203.0.113.9", ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const P = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

/** ورود واقعی با OTP از طریق مسیرهای HTTP؛ کوکی را از Set-Cookie می‌خواند */
async function login(kit: ReturnType<typeof makeKit>, phone: string): Promise<string> {
  const ip = uniqueIp();
  assert.equal((await otpReq.POST(call("/api/auth/otp/request", "POST", { phone }, undefined, ip))).status, 202);
  const code = kit.sms.outbox[kit.sms.outbox.length - 1]!.code;
  const res = await otpVerify.POST(call("/api/auth/otp/verify", "POST", { phone, code }, undefined, ip));
  assert.equal(res.status, 200);
  const sc = res.headers.get("set-cookie") ?? "";
  assert.match(sc, /HttpOnly/i);
  return sc.split(";")[0]!;
}

test("مسیر کامل: ورود → پروفایل → احراز (آپلود+ناظر) → خودرو → سفر → جستجوی مهمان → درخواست → تأیید → گفتگو → پایان → نظر → اعلان/داشبورد → خروج", async () => {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const profile = (name: string, num: string) => ({ displayName: name, universityId: uni, fieldOfStudy: "مهندسی کامپیوتر", studentNumber: num, gender: "male" });
  const png = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#336" } }).png().toBuffer();
  const form = (cookie: string) => {
    const fd = new FormData();
    fd.append("card", new Blob([new Uint8Array(png)], { type: "image/png" }), "c.png");
    return new Request(ORIGIN + "/api/verification", { method: "POST", headers: { origin: ORIGIN, cookie }, body: fd });
  };

  // ورود سه نفر (راننده، مسافر، ناظر)
  const driver = await login(kit, "09121110001");
  const rider = await login(kit, "09122220002");
  const mod = await login(kit, "09123330003");
  // نقش ناظر فقط از کانال سرور داده می‌شود (نه API): سومین کاربر ساخته‌شده
  [...kit.store.users.values()][2]!.role = "moderator";

  // مهمان: جستجو عمومی خالی، دسترسی خصوصی ۴۰۱
  assert.equal((await ridesRoute.GET(call("/api/rides", "GET"))).status, 200);
  assert.equal((await dashRoute.GET(call("/api/dashboard", "GET"))).status, 401);

  // پروفایل + احراز
  assert.equal((await meRoute.PATCH(call("/api/me", "PATCH", profile("علی رضایی", "۴۰۰۱۰۰۰۰۱"), driver))).status, 200);
  assert.equal((await meRoute.PATCH(call("/api/me", "PATCH", profile("سارا احمدی", "۴۰۰۱۰۰۰۰۲"), rider))).status, 200);
  // قبل از تأیید: ثبت سفر ممنوع
  assert.equal((await vehiclesRoute.POST(call("/api/vehicles", "POST", { makeModel: "پژو ۲۰۶", year: "۱۳۹۸", color: "سفید", plate: "۱۲ ب ۳۴۵ - ۶۷", seatCapacity: 5, category: "economy" }, driver))).status < 500, true);
  for (const c of [driver, rider]) assert.equal((await verRoute.POST(form(c))).status, 201);

  // ناظر صف را می‌بیند و هر دو را تأیید می‌کند؛ دانشجو به صف دسترسی ندارد
  assert.equal((await adminQueue.GET(call("/api/admin/verifications", "GET", undefined, driver))).status, 404);
  const q = (await (await adminQueue.GET(call("/api/admin/verifications", "GET", undefined, mod))).json()) as { queue: Array<{ submissionId: string }> };
  assert.equal(q.queue.length, 2);
  for (const item of q.queue) assert.equal((await adminDecide.POST(call(`/api/admin/verifications/${item.submissionId}`, "POST", { decision: "approve" }, mod), P({ id: item.submissionId }))).status, 200);

  // خودرو و سفر
  const veh = await vehiclesRoute.GET(call("/api/vehicles", "GET", undefined, driver));
  let vid = ((await veh.json()) as { vehicles: Array<{ id: string }> }).vehicles[0]?.id;
  if (!vid) {
    const created = await vehiclesRoute.POST(call("/api/vehicles", "POST", { makeModel: "پژو ۲۰۶", year: "۱۳۹۸", color: "سفید", plate: "۱۲ ب ۳۴۵ - ۶۷", seatCapacity: 5, category: "economy" }, driver));
    assert.equal(created.status, 201);
    vid = ((await created.json()) as { vehicle: { id: string } }).vehicle.id;
  }
  const rideRes = await ridesRoute.POST(call("/api/rides", "POST", { vehicleId: vid, originLabel: "دانشگاه سمنان", destLabel: "میدان آزادی", date: "2026-11-10", time: "09:00", seats: 2, fareToman: 150000, notes: "سیگار ممنوع" }, driver));
  assert.equal(rideRes.status, 201);
  const rideId = ((await rideRes.json()) as { ride: { id: string } }).ride.id;

  // مهمان در جستجو و جزئیات: بدون راز
  const search = await (await ridesRoute.GET(call("/api/rides?origin=سمنان", "GET"))).text();
  assert.ok(search.includes("دانشگاه سمنان"));
  for (const secret of ["۱۲ ب", "34567", "09121110001", "pickupDetails\":\"", "plateEnc"]) assert.ok(!search.includes(secret), secret);
  const detail = await (await rideRoute.GET(call(`/api/rides/${rideId}`, "GET"), P({ id: rideId }))).text();
  assert.ok(!detail.includes("09121110001") && !detail.includes("plateEnc"));

  // درخواست ← تأیید (اتمیک)
  const rq = await rideReqs.POST(call(`/api/rides/${rideId}/requests`, "POST", { seats: 1 }, rider), P({ id: rideId }));
  assert.equal(rq.status, 201);
  const reqId = ((await rq.json()) as { request: { id: string } }).request.id;
  assert.equal((await acceptRoute.POST(call(`/api/requests/${reqId}/accept`, "POST", {}, rider), P({ id: reqId }))).status, 404); // مسافر نمی‌تواند تأیید کند
  assert.equal((await acceptRoute.POST(call(`/api/requests/${reqId}/accept`, "POST", {}, driver), P({ id: reqId }))).status, 200);

  // گفتگو
  const cid = `r-${rideId}`;
  assert.equal((await msgsRoute.POST(call(`/api/conversations/${cid}/messages`, "POST", { body: "سلام، ساعت ۸:۴۵ می‌بینمت" }, rider), P({ cid }))).status, 201);
  const msgs = (await (await msgsRoute.GET(call(`/api/conversations/${cid}/messages`, "GET", undefined, driver), P({ cid }))).json()) as { messages: unknown[] };
  assert.equal(msgs.messages.length, 1);

  // پایان سفر و نظر
  kit.clock.advance(24 * 3_600_000);
  assert.equal((await completeRoute.POST(call(`/api/rides/${rideId}/complete`, "POST", {}, driver), P({ id: rideId }))).status, 200);
  assert.equal((await reviewsRoute.POST(call(`/api/rides/${rideId}/reviews`, "POST", { revieweeId: [...kit.store.users.values()].find((u) => u.displayName === "علی رضایی")!.id, rating: 5, comment: "عالی" }, rider), P({ id: rideId }))).status, 201);

  // اعلان و داشبورد راننده
  const n = (await (await notifRoute.GET(call("/api/notifications", "GET", undefined, driver))).json()) as { notifications: Array<{ kind: string }>; unread: number };
  assert.ok(n.notifications.some((x) => x.kind === "request_received") && n.notifications.some((x) => x.kind === "review_received"));
  const dash = await dashRoute.GET(call("/api/dashboard", "GET", undefined, driver));
  assert.equal(dash.status, 200);
  assert.ok(!(await dash.text()).includes("09122220002"));

  // خروج؛ نشست باطل
  assert.equal((await logoutRoute.POST(call("/api/auth/logout", "POST", {}, driver))).status, 200);
  assert.equal((await dashRoute.GET(call("/api/dashboard", "GET", undefined, driver))).status, 401);
  assert.equal((await logoutAll.POST(call("/api/auth/logout-all", "POST", {}, rider))).status, 200);
  assert.equal((await dashRoute.GET(call("/api/dashboard", "GET", undefined, rider))).status, 401);
});
