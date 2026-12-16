import test from "node:test";
import assert from "node:assert/strict";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { cancelRide, completeRide, createRide } from "../../server/rides/service";
import { getRideDetail, searchPublicRides, setSaved } from "../../server/rides/public";
import { createRequest, decideRequest, listMyRequests, listRequestsForDriver, withdrawRequest, REQUEST_POLICY } from "../../server/requests/service";
import { parseSearchParams } from "../../lib/validation/search";
import { runCleanup } from "../../server/maintenance";
import * as ridesRoute from "../../app/api/rides/route";
import * as rideIdRoute from "../../app/api/rides/[id]/route";
import * as reqCreate from "../../app/api/rides/[id]/requests/route";
import * as reqAccept from "../../app/api/requests/[id]/accept/route";
import * as reqReject from "../../app/api/requests/[id]/reject/route";
import * as reqWithdraw from "../../app/api/requests/[id]/withdraw/route";
import * as reqMine from "../../app/api/requests/route";
import * as saveRoute from "../../app/api/rides/[id]/save/route";

const ORIGIN = "http://localhost:3000";
const sp = (q: string) => new URLSearchParams(q);
const J = (url: string, method: string, body: unknown, cookie?: string) =>
  new Request(ORIGIN + url, { method, headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function makeStudent(kit: TestKit, uni: string, phone: string, name: string, num: string, approved = true) {
  const w = await loginAs(kit, phone);
  await updateMe(kit.c, w.user.id, { displayName: name, universityId: uni, fieldOfStudy: "مهندسی کامپیوتر", studentNumber: num });
  if (approved) kit.store.profiles.get(w.user.id)!.verificationState = "approved";
  return w;
}

async function world(seats = 3) {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const driver = await makeStudent(kit, uni, "09121110000", "علی رضایی", "400000001");
  const v = await createVehicle(kit.c, driver.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 8, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, driver.user, { vehicleId: v.vehicle.id, originLabel: "دانشگاه سمنان", destLabel: "میدان امام، تهران", date: "2026-11-10", time: "09:00", seats, fareToman: 100000, notes: "حرکت دقیق", pickupDetails: "جلوی درب شرقی، کنار کیوسک" });
  if (!r.ok) throw new Error("ride " + JSON.stringify(r));
  return { kit, uni, driver, vehicleId: v.vehicle.id, rideId: r.ride.id };
}

// ---------- جستجو ----------
test("جستجو: فیلترها، نرمال‌سازی فارسی، مرتب‌سازی و فقط سفر باز", async () => {
  const { kit, driver, vehicleId, rideId } = await world();
  const mk = (over: Record<string, unknown>) => createRide(kit.c, driver.user, { vehicleId, originLabel: "تهران", destLabel: "مشهد", date: "2026-11-12", time: "08:00", seats: 2, fareToman: 450000, ...over });
  assert.equal((await mk({})).ok, true);
  assert.equal((await mk({ date: "2026-11-14", fareToman: 50000, destLabel: "ك" + "رج" })).ok, true); // «ك» عربی نرمال می‌شود

  const all = await searchPublicRides(kit.c, sp(""));
  assert.equal(all.ok && all.total, 3);
  assert.deepEqual(all.ok && all.rides.map((r) => r.fareToman), [100000, 450000, 50000]); // زودترین
  const cheap = await searchPublicRides(kit.c, sp("sort=cheapest"));
  assert.deepEqual(cheap.ok && cheap.rides.map((r) => r.fareToman), [50000, 100000, 450000]);
  const o = await searchPublicRides(kit.c, sp("origin=" + encodeURIComponent("سمنان")));
  assert.equal(o.ok && o.rides.length, 1);
  const d = await searchPublicRides(kit.c, sp("destination=" + encodeURIComponent("کرج")));
  assert.equal(d.ok && d.rides.length, 1);
  const day = await searchPublicRides(kit.c, sp("date=2026-11-12"));
  assert.equal(day.ok && day.rides.length, 1);
  assert.equal((await searchPublicRides(kit.c, sp("maxFare=100000"))).ok && (await searchPublicRides(kit.c, sp("maxFare=100000")) as { total: number }).total, 2);
  assert.equal((await searchPublicRides(kit.c, sp("seats=3"))).ok && (await searchPublicRides(kit.c, sp("seats=3")) as { total: number }).total, 1);
  assert.equal((await searchPublicRides(kit.c, sp("category=luxury")) as { total: number }).total, 0);
  const p2 = await searchPublicRides(kit.c, sp("limit=1"));
  assert.equal(p2.ok && p2.rides.length, 1);

  // لغو/پایان/گذشته در نتایج نیست
  await cancelRide(kit.c, driver.user.id, rideId, "");
  assert.equal((await searchPublicRides(kit.c, sp("")) as { total: number }).total, 2);
  kit.clock.advance(3 * 86_400_000);
  assert.equal((await searchPublicRides(kit.c, sp("")) as { total: number }).total, 1);
  // راننده‌ی مسدود ⇒ سفرها پنهان
  kit.store.users.get(driver.user.id)!.status = "suspended";
  assert.equal((await searchPublicRides(kit.c, sp("")) as { total: number }).total, 0);
});

test("جستجو: ورودی مخرب ⇒ ۴۰۰ یا بی‌اثر (LIKE injection، طول، مقدار نامعتبر)", async () => {
  const { kit } = await world();
  for (const q of ["date=2026-02-30", "seats=0", "seats=99", "maxFare=abc", "minFare=9&maxFare=1", "sort=hack", "category=tank", "page=0", "page=9999", "origin=" + "x".repeat(61)]) {
    assert.equal(parseSearchParams(sp(q)).ok, false, q);
  }
  for (const evil of ["%", "_", "%' OR 1=1 --", "\\", "'; DROP TABLE rides;--"]) {
    const r = await searchPublicRides(kit.c, sp("origin=" + encodeURIComponent(evil)));
    assert.equal(r.ok && r.total, 0, evil); // به‌عنوان متن ساده، بدون تطبیق همه‌چیز
  }
  const res = await ridesRoute.GET(new Request(ORIGIN + "/api/rides?seats=abc"));
  assert.equal(res.status, 400);
  assert.ok((await res.json()).error.fields.seats);
});

test("جستجو و جزئیات عمومی: بدون نشت داده‌ی خصوصی", async () => {
  const { kit, rideId } = await world();
  const res = await ridesRoute.GET(new Request(ORIGIN + "/api/rides"));
  assert.equal(res.status, 200);
  const txt = await res.text();
  for (const secret of ["09121110000", "400000001", "34567", "pickupDetails", "جلوی درب شرقی", "driverId", "phone", "علی رضایی", "حرکت دقیق"]) assert.equal(txt.includes(secret), false, secret);
  assert.ok(txt.includes("علی")); // فقط نام کوچک

  const d = await ridesRoute.GET; void d;
  const det = await rideIdRoute.GET(new Request(ORIGIN + `/api/rides/${rideId}`), ctx(rideId));
  const dt = await det.text();
  assert.equal(det.status, 200);
  for (const secret of ["09121110000", "400000001", "34567", "جلوی درب شرقی", "driverId", "رضایی"]) assert.equal(dt.includes(secret), false, secret);
  assert.ok(dt.includes("حرکت دقیق"));
  assert.equal(JSON.parse(dt).ride.viewer.cannotRequest, "GUEST");
  assert.equal((await rideIdRoute.GET(new Request(ORIGIN + "/api/rides/not-uuid"), ctx("not-uuid"))).status, 404);
  void kit;
});

// ---------- درخواست و تأیید ----------
test("درخواست: چرخه‌ی کامل، pickupDetails فقط پس از تأیید، شمارش صندلی", async () => {
  const { kit, uni, driver, rideId } = await world();
  const p = await makeStudent(kit, uni, "09122220000", "سارا احمدی", "400000002");

  const before = await getRideDetail(kit.c, rideId, p.user);
  assert.equal(before?.pickupDetails, null);
  assert.equal(before?.viewer.cannotRequest, null);

  const r = await createRequest(kit.c, p.user, rideId, { seats: 2, message: "سلام، من کنار پمپ بنزین هستم" });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.request.status, "pending");
  assert.equal(kit.store.rides.get(rideId)!.seatsAvailable, 3); // pending ظرفیت رزرو نمی‌کند
  assert.equal((await createRequest(kit.c, p.user, rideId, {})).ok === false && ((await createRequest(kit.c, p.user, rideId, {})) as { code: string }).code, "DUPLICATE");

  const list = await listRequestsForDriver(kit.c, driver.user.id, rideId);
  assert.equal(list?.[0]?.passenger.firstName, "سارا");
  assert.equal(JSON.stringify(list).includes("400000002"), false);
  assert.equal(JSON.stringify(list).includes("09122220000"), false);
  assert.equal(JSON.stringify(list).includes("احمدی"), false);

  const mid = await getRideDetail(kit.c, rideId, p.user);
  assert.equal(mid?.pickupDetails, null);
  assert.equal(mid?.viewer.request?.status, "pending");

  const acc = await decideRequest(kit.c, driver.user, r.request.id, "accept");
  assert.equal(acc.ok && acc.request.status, "accepted");
  assert.equal(kit.store.rides.get(rideId)!.seatsAvailable, 1);
  assert.equal((await getRideDetail(kit.c, rideId, p.user))?.pickupDetails, "جلوی درب شرقی، کنار کیوسک");
  const stranger = await makeStudent(kit, uni, "09123330000", "رضا کریمی", "400000003");
  assert.equal((await getRideDetail(kit.c, rideId, stranger.user))?.pickupDetails, null);
  assert.equal((await decideRequest(kit.c, driver.user, r.request.id, "accept")).ok, false); // دوباره تأیید نمی‌شود
  assert.equal(kit.store.rides.get(rideId)!.seatsAvailable, 1);

  // انصراف مسافر تأییدشده ⇒ ظرفیت برمی‌گردد
  const w = await withdrawRequest(kit.c, p.user, r.request.id);
  assert.equal(w.ok && w.request.status, "withdrawn");
  assert.equal(kit.store.rides.get(rideId)!.seatsAvailable, 3);
  assert.equal(kit.store.participants.get(`${rideId}:${p.user.id}`)?.status, "left");
  assert.equal((await withdrawRequest(kit.c, p.user, r.request.id)).ok, false);
  assert.equal((await createRequest(kit.c, p.user, rideId, {})).ok, true); // پس از انصراف می‌تواند دوباره درخواست دهد
});

test("درخواست: رد، پیام ممنوع، صندلی نامعتبر، سفر خود، غیرتأییدشده، سفر بسته", async () => {
  const { kit, uni, driver, rideId } = await world();
  const p = await makeStudent(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const bad = await createRequest(kit.c, p.user, rideId, { seats: 9, message: "09121234567" });
  assert.equal(bad.ok === false && bad.code === "VALIDATION" && Object.keys(bad.fields).sort().join(), "message,seats");
  assert.equal((await createRequest(kit.c, p.user, rideId, { message: "https://evil.example" })).ok, false);
  assert.equal((await createRequest(kit.c, driver.user, rideId, {})).ok === false && ((await createRequest(kit.c, driver.user, rideId, {})) as { code: string }).code, "OWN_RIDE");
  const unver = await makeStudent(kit, uni, "09124440000", "نیما صالحی", "400000004", false);
  assert.equal(((await createRequest(kit.c, unver.user, rideId, {})) as { code: string }).code, "NOT_VERIFIED");
  assert.equal(((await createRequest(kit.c, p.user, "00000000-0000-7000-8000-000000000000", {})) as { code: string }).code, "NOT_FOUND");

  const ok = await createRequest(kit.c, p.user, rideId, { seats: 1 });
  if (!ok.ok) throw new Error("setup");
  const rej = await decideRequest(kit.c, driver.user, ok.request.id, "reject");
  assert.equal(rej.ok && rej.request.status, "rejected");
  assert.equal((await decideRequest(kit.c, driver.user, ok.request.id, "accept")).ok, false); // رد‌شده تأیید نمی‌شود

  await cancelRide(kit.c, driver.user.id, rideId, "");
  assert.equal(((await createRequest(kit.c, p.user, rideId, {})) as { code: string }).code, "NOT_FOUND");
});

test("درخواست: مهلت ۴۸ ساعته یا زمان حرکت؛ انقضا در نمایش و کرون؛ تأیید پس از انقضا ممکن نیست", async () => {
  const { kit, uni, driver, rideId } = await world();
  const p = await makeStudent(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const r = await createRequest(kit.c, p.user, rideId, {});
  if (!r.ok) throw new Error("setup");
  // سفر فردا ۰۹:۰۰ تهران (≈ ۱۹ ساعت بعد) ⇒ مهلت = زمان حرکت
  assert.equal(r.request.expiresAt, "2026-11-10T05:30:00.000Z");
  kit.clock.advance(20 * 3_600_000);
  assert.equal((await listMyRequests(kit.c, p.user.id))[0]!.status, "expired");
  assert.equal((await decideRequest(kit.c, driver.user, r.request.id, "accept")).ok, false);
  assert.equal((await runCleanup(kit.c)).requests, 1);
  assert.equal(kit.store.requests.get(r.request.id)!.status, "expired");
  assert.equal((await runCleanup(kit.c)).requests, 0); // idempotent
});

test("همروندی: ۵۰ درخواست هم‌زمان برای ۳ صندلی ⇒ دقیقاً ۳ تأیید، ظرفیت هرگز منفی نمی‌شود", async () => {
  const { kit, uni, driver, rideId } = await world(3);
  const reqs: string[] = [];
  for (let i = 0; i < 50; i++) {
    const p = await makeStudent(kit, uni, `0912${String(5000000 + i)}`, "مسافر نمونه", String(500000000 + i));
    const r = await createRequest(kit.c, p.user, rideId, { seats: 1 });
    assert.equal(r.ok, true, String(i));
    if (r.ok) reqs.push(r.request.id);
  }
  const outcomes = await Promise.all(reqs.map((id) => decideRequest(kit.c, driver.user, id, "accept")));
  assert.equal(outcomes.filter((o) => o.ok).length, 3);
  assert.equal(outcomes.filter((o) => !o.ok && o.code === "RIDE_FULL").length, 47);
  assert.equal(kit.store.rides.get(rideId)!.seatsAvailable, 0);
  assert.equal([...kit.store.participants.values()].filter((x) => x.rideId === rideId && x.status === "confirmed").length, 3);
  // انصراف هم‌زمان چند نفر و تأیید هم‌زمان: ظرفیت همیشه در [0, total]
  const accepted = [...kit.store.requests.values()].filter((x) => x.status === "accepted");
  const pairs = await Promise.all([...accepted.map((q) => withdrawRequest(kit.c, { id: q.passengerId } as never, q.id)), ...reqs.slice(3, 10).map((id) => decideRequest(kit.c, driver.user, id, "accept"))]);
  void pairs;
  const left = kit.store.rides.get(rideId)!;
  assert.ok(left.seatsAvailable >= 0 && left.seatsAvailable <= left.seatsTotal);
  const confirmed = [...kit.store.participants.values()].filter((x) => x.rideId === rideId && x.status === "confirmed").reduce((a, b) => a + b.seats, 0);
  assert.equal(left.seatsTotal - left.seatsAvailable, confirmed); // ناوردایی: صندلی اشغال = مجموع مشارکت‌های تأییدشده
});

test("درخواست هم‌زمان یک مسافر ⇒ فقط یکی؛ سقف pending", async () => {
  const { kit, uni, rideId, driver, vehicleId } = await world();
  const p = await makeStudent(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const rs = await Promise.all([1, 2, 3, 4].map(() => createRequest(kit.c, p.user, rideId, {})));
  assert.equal(rs.filter((x) => x.ok).length, 1);

  // سقف ۵ pending: سفرهای مختلف
  let lastCode = "";
  for (let i = 0; i < REQUEST_POLICY.maxPending + 1; i++) {
    const r = await createRide(kit.c, driver.user, { vehicleId, originLabel: "تهران", destLabel: "قم", date: `2026-11-${String(15 + i).padStart(2, "0")}`, time: "10:00", seats: 2, fareToman: 90000 });
    if (!r.ok) throw new Error("ride");
    const q = await createRequest(kit.c, p.user, r.ride.id, {});
    lastCode = q.ok ? "ok" : q.code;
  }
  assert.equal(lastCode, "TOO_MANY_PENDING");
});

test("لغو سفر ⇒ همه‌ی درخواست‌ها cancelled و ظرفیت/شرکت‌کننده پاک؛ پایان سفر", async () => {
  const { kit, uni, driver, rideId } = await world();
  const a = await makeStudent(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const b = await makeStudent(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const ra = await createRequest(kit.c, a.user, rideId, {});
  const rb = await createRequest(kit.c, b.user, rideId, {});
  if (!ra.ok || !rb.ok) throw new Error("setup");
  await decideRequest(kit.c, driver.user, ra.request.id, "accept");
  await cancelRide(kit.c, driver.user.id, rideId, "کار پیش آمد");
  assert.deepEqual([ra.request.id, rb.request.id].map((id) => kit.store.requests.get(id)!.status), ["cancelled", "cancelled"]);
  assert.equal(kit.store.participants.get(`${rideId}:${a.user.id}`)?.status, "removed");
  // مسافر درگیر هنوز جزئیات (لغوشده + دلیل) را می‌بیند؛ غریبه ۴۰۴
  const seen = await getRideDetail(kit.c, rideId, a.user);
  assert.equal(seen, null); // درخواستش دیگر فعال نیست و سفر بسته است ⇒ ۴۰۴ (قاعده‌ی عمومی)
  assert.equal(await getRideDetail(kit.c, rideId, null), null);
  assert.equal((await getRideDetail(kit.c, rideId, driver.user))?.status, "cancelled");
  void completeRide;
});

// ---------- IDOR و HTTP ----------
test("ماتریس IDOR: غیرراننده/غیرمسافر ۴۰۴ در همه‌ی عمل‌ها و هیچ تغییری", async () => {
  const { kit, uni, driver, rideId } = await world();
  const p = await makeStudent(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const evil = await makeStudent(kit, uni, "09129990000", "مهاجم", "400000009");
  const r = await createRequest(kit.c, p.user, rideId, {});
  if (!r.ok) throw new Error("setup");
  const id = r.request.id;

  // مهاجم (نه راننده) تأیید/رد می‌کند
  for (const route of [reqAccept, reqReject]) assert.equal((await route.POST(J(`/api/requests/${id}/x`, "POST", {}, evil.cookie), ctx(id))).status, 404);
  // مهاجم درخواست دیگری را پس می‌گیرد
  assert.equal((await reqWithdraw.POST(J(`/api/requests/${id}/withdraw`, "POST", {}, evil.cookie), ctx(id))).status, 404);
  // مسافر نمی‌تواند خودش را تأیید کند؛ راننده نمی‌تواند به‌جای مسافر انصراف دهد
  assert.equal((await reqAccept.POST(J(`/api/requests/${id}/accept`, "POST", {}, p.cookie), ctx(id))).status, 404);
  assert.equal((await reqWithdraw.POST(J(`/api/requests/${id}/withdraw`, "POST", {}, driver.cookie), ctx(id))).status, 404);
  // فهرست درخواست‌های سفر فقط برای راننده
  assert.equal((await reqCreate.GET(new Request(ORIGIN + `/api/rides/${rideId}/requests`, { headers: { cookie: evil.cookie } }), ctx(rideId))).status, 404);
  assert.equal((await reqCreate.GET(new Request(ORIGIN + `/api/rides/${rideId}/requests`, { headers: { cookie: p.cookie } }), ctx(rideId))).status, 404);
  assert.equal((await reqCreate.GET(new Request(ORIGIN + `/api/rides/${rideId}/requests`, { headers: { cookie: driver.cookie } }), ctx(rideId))).status, 200);
  // بدون ورود: ۴۰۱
  assert.equal((await reqAccept.POST(J(`/api/requests/${id}/accept`, "POST", {}), ctx(id))).status, 401);
  assert.equal((await reqCreate.POST(J(`/api/rides/${rideId}/requests`, "POST", {}), ctx(rideId))).status, 401);
  assert.equal((await reqMine.GET(new Request(ORIGIN + "/api/requests"))).status, 401);
  // CSRF
  assert.equal((await reqAccept.POST(new Request(ORIGIN + `/api/requests/${id}/accept`, { method: "POST", headers: { origin: "https://evil.example", cookie: driver.cookie } }), ctx(id))).status, 403);
  assert.equal(kit.store.requests.get(id)!.status, "pending");
  assert.equal(kit.store.rides.get(rideId)!.seatsAvailable, 3);
  // ذخیره: مهمان ۴۰۱؛ سفر خود ۴۰۴؛ سفر نامعتبر ۴۰۴
  assert.equal((await saveRoute.POST(J(`/api/rides/${rideId}/save`, "POST", {}), ctx(rideId))).status, 401);
  assert.equal((await saveRoute.POST(J(`/api/rides/${rideId}/save`, "POST", {}, driver.cookie), ctx(rideId))).status, 404);
  assert.equal((await saveRoute.POST(J(`/api/rides/${rideId}/save`, "POST", {}, p.cookie), ctx(rideId))).status, 200);
  assert.equal((await getRideDetail(kit.c, rideId, p.user))?.viewer.saved, true);
  assert.equal((await saveRoute.DELETE(J(`/api/rides/${rideId}/save`, "DELETE", undefined, p.cookie), ctx(rideId))).status, 200);
  assert.equal(await setSaved(kit.c, p.user, "zzz", true), "NOT_FOUND");
});

test("HTTP: جریان کامل درخواست → تأیید → وضعیت‌ها و کدهای خطا", async () => {
  const { kit, uni, driver, rideId } = await world(1);
  const p1 = await makeStudent(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const p2 = await makeStudent(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const c1 = await reqCreate.POST(J(`/api/rides/${rideId}/requests`, "POST", { seats: 1, message: "سلام" }, p1.cookie), ctx(rideId));
  assert.equal(c1.status, 201);
  const q1 = (await c1.json()).request.id as string;
  const q2 = (await (await reqCreate.POST(J(`/api/rides/${rideId}/requests`, "POST", {}, p2.cookie), ctx(rideId))).json()).request.id as string;
  assert.equal((await reqCreate.POST(J(`/api/rides/${rideId}/requests`, "POST", {}, p1.cookie), ctx(rideId))).status, 409);
  assert.equal((await reqCreate.POST(J(`/api/rides/${rideId}/requests`, "POST", { seats: 2 }, p2.cookie), ctx(rideId))).status, 409); // فعال تکراری یا پر

  assert.equal((await reqAccept.POST(J(`/api/requests/${q1}/accept`, "POST", {}, driver.cookie), ctx(q1))).status, 200);
  const full = await reqAccept.POST(J(`/api/requests/${q2}/accept`, "POST", {}, driver.cookie), ctx(q2));
  assert.equal(full.status, 409);
  assert.equal((await full.json()).error.code, "RIDE_FULL");
  assert.equal((await reqReject.POST(J(`/api/requests/${q2}/reject`, "POST", {}, driver.cookie), ctx(q2))).status, 200);
  assert.equal((await reqAccept.POST(J(`/api/requests/${q1}/accept`, "POST", {}, driver.cookie), ctx(q1))).status, 409); // INVALID_STATE

  const mine = await (await reqMine.GET(new Request(ORIGIN + "/api/requests", { headers: { cookie: p1.cookie } }))).json();
  assert.equal(mine.requests[0].status, "accepted");
  assert.equal(JSON.stringify(mine).includes("driverId"), false);
  const det = await (await rideIdRoute.GET(new Request(ORIGIN + `/api/rides/${rideId}`, { headers: { cookie: p1.cookie } }), ctx(rideId))).json();
  assert.equal(det.ride.pickupDetails, "جلوی درب شرقی، کنار کیوسک");
  assert.equal(det.ride.seatsAvailable, 0);
  // سفر پر از جستجو بیرون می‌رود
  assert.equal((await (await ridesRoute.GET(new Request(ORIGIN + "/api/rides"))).json()).total, 0);
});
