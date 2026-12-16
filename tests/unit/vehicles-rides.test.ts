import test from "node:test";
import assert from "node:assert/strict";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle, deleteVehicle, listVehicles, updateVehicle } from "../../server/vehicles/service";
import { cancelRide, completeRide, createRide, getMyRide, listMyRides, updateRide } from "../../server/rides/service";
import { validateDeparture, validateFare, validateNotes, validatePlate, validateSeats } from "../../lib/validation/rides";
import * as vehiclesRoute from "../../app/api/vehicles/route";
import * as vehicleIdRoute from "../../app/api/vehicles/[id]/route";
import * as ridesRoute from "../../app/api/rides/route";
import * as rideIdRoute from "../../app/api/rides/[id]/route";
import * as cancelRoute from "../../app/api/rides/[id]/cancel/route";
import * as completeRoute from "../../app/api/rides/[id]/complete/route";

const ORIGIN = "http://localhost:3000";
const vehicleBody = (over: Record<string, unknown> = {}) => ({ makeModel: "پژو ۲۰۶", year: "۱۳۹۸", color: "سفید", plate: "۱۲ ب ۳۴۵ - ۶۷", seatCapacity: 5, category: "economy", ...over });
const rideBody = (vehicleId: string, over: Record<string, unknown> = {}) => ({ vehicleId, originLabel: "دانشگاه سمنان", destLabel: "میدان امام، تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: "۱۰۰٬۰۰۰", notes: "حرکت دقیق", ...over });

async function setup(opts: { approved?: boolean } = {}) {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const who = await loginAs(kit, "09121110000");
  await updateMe(kit.c, who.user.id, { displayName: "علی رضایی", universityId: uni, fieldOfStudy: "مهندسی", studentNumber: "400123456" });
  if (opts.approved !== false) kit.store.profiles.get(who.user.id)!.verificationState = "approved";
  const v = await createVehicle(kit.c, who.user.id, vehicleBody());
  assert.equal(v.ok, true);
  return { kit, uni, ...who, vehicleId: v.ok ? v.vehicle.id : "" };
}

// ---------- اعتبارسنجی ----------
test("اعتبارسنجی: پلاک، قیمت، صندلی، توضیحات، زمان", () => {
  const p = validatePlate("۱۲ الف ۳۴۵-۶۷");
  assert.deepEqual(p.ok && [p.value.canonical, p.value.last2, p.value.pretty], ["12ا34567", "67", "12 ا 345 - 67"]);
  for (const bad of ["", "1234567", "12ب34567x", "12 Q 345 67", "1ب34567", 12, null]) assert.equal(validatePlate(bad).ok, false, String(bad));

  assert.equal(validateFare("۱۰۰٬۰۰۰").ok, true);
  for (const bad of [9_000, 5_001_000, 100_500, "abc", -1, 1.5, "", null]) assert.equal(validateFare(bad).ok, false, String(bad));
  assert.equal(validateSeats(3, 5).ok, true);
  assert.equal(validateSeats(5, 5).ok, false); // راننده یک صندلی می‌گیرد
  assert.equal(validateSeats(0, 5).ok, false);
  assert.equal(validateSeats(1, 1).ok, false);
  assert.equal(validateSeats(7, 8).ok, true);
  assert.equal(validateSeats(8, 9).ok, false);

  assert.equal(validateNotes("لطفاً سر وقت باشید").ok, true);
  for (const bad of ["تماس 09123456789", "۰۹۱۲۳۴۵۶۷۸۹", "09 12 345 67 89", "+98 912 345 6789", "https://evil.example", "www.x.ir", "آیدی @ali", "تلگرام ali", "x".repeat(501)]) {
    assert.equal(validateNotes(bad).ok, false, bad.slice(0, 20));
  }
  assert.deepEqual(validateNotes("   "), { ok: true, value: null });
});

test("اعتبارسنجی زمان: وقت تهران، حداقل ۳۰ دقیقه، حداکثر ۶۰ روز، تاریخ ناممکن", () => {
  const now = new Date("2026-11-09T10:00:00Z"); // ۱۳:۳۰ تهران
  const d = validateDeparture({ date: "2026-11-10", time: "09:00" }, now);
  assert.equal(d.ok && d.value.toISOString(), "2026-11-10T05:30:00.000Z"); // ۰۹:۰۰ تهران = ۰۵:۳۰ UTC
  assert.equal(validateDeparture({ date: "2026-11-09", time: "13:59" }, now).ok, false); // < ۳۰ دقیقه
  assert.equal(validateDeparture({ date: "2026-11-09", time: "14:01" }, now).ok, true);
  assert.equal(validateDeparture({ date: "2026-11-08", time: "20:00" }, now).ok, false);
  assert.equal(validateDeparture({ date: "2027-01-20", time: "10:00" }, now).ok, false); // > ۶۰ روز
  for (const bad of [{ date: "2026-02-30", time: "10:00" }, { date: "2026-13-01", time: "10:00" }, { date: "x", time: "10:00" }, { date: "2026-11-10", time: "25:00" }, { date: "2026-11-10", time: "" }, { date: null, time: null }]) {
    assert.equal(validateDeparture(bad, now).ok, false, JSON.stringify(bad));
  }
});

// ---------- خودرو ----------
test("خودرو: ایجاد، رمزنگاری پلاک، سقف ۳، مالکیت (IDOR)، ویرایش و حذف", async () => {
  const { kit, user, vehicleId } = await setup();
  const rec = kit.store.vehicles.get(vehicleId)!;
  assert.equal(rec.plateEnc.startsWith("v1:"), true);
  assert.equal(rec.plateEnc.includes("34567"), false);
  assert.equal(rec.plateLast2, "67");
  const mine = await listVehicles(kit.c, user.id);
  assert.equal(mine[0]!.plate, "12 ب 345 - 67");
  assert.equal(mine[0]!.year, 1398);

  const bad = await createVehicle(kit.c, user.id, vehicleBody({ makeModel: "<b>x</b>", year: 1200, plate: "bad", seatCapacity: 1, category: "x" }));
  assert.equal(bad.ok === false && bad.code === "VALIDATION" && Object.keys(bad.fields).length, 5);

  assert.equal((await createVehicle(kit.c, user.id, vehicleBody({ plate: "22 ج 111 - 11" }))).ok, true);
  assert.equal((await createVehicle(kit.c, user.id, vehicleBody({ plate: "33 د 222 - 22" }))).ok, true);
  const over = await createVehicle(kit.c, user.id, vehicleBody({ plate: "44 س 333 - 33" }));
  assert.equal(over.ok === false && over.code, "LIMIT_REACHED");

  const other = await loginAs(kit, "09122220000");
  for (const r of [await updateVehicle(kit.c, other.user.id, vehicleId, { color: "سیاه" }), await deleteVehicle(kit.c, other.user.id, vehicleId)]) assert.equal(r.ok === false && r.code, "NOT_FOUND");
  assert.equal((await updateVehicle(kit.c, other.user.id, "not-a-uuid", { color: "سیاه" })).ok, false);

  const up = await updateVehicle(kit.c, user.id, vehicleId, { color: "مشکی", plate: "55 ه 444 - 44" });
  assert.equal(up.ok && up.vehicle.plate, "55 ه 444 - 44");
  assert.equal(kit.store.vehicles.get(vehicleId)!.plateLast2, "44");
  assert.equal((await updateVehicle(kit.c, user.id, vehicleId, {})).ok, false);
  assert.equal((await deleteVehicle(kit.c, user.id, vehicleId)).ok, true);
  assert.equal((await listVehicles(kit.c, user.id)).length, 2);
  assert.equal((await updateVehicle(kit.c, user.id, vehicleId, { color: "آبی" })).ok, false); // حذف‌شده
});

// ---------- سفر ----------
test("سفر: ثبت موفق، نمای بدون پلاک کامل، ساعت UTC صحیح", async () => {
  const { kit, user, vehicleId } = await setup();
  const r = await createRide(kit.c, user, rideBody(vehicleId));
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.ride.departureAt, "2026-11-10T05:30:00.000Z");
  assert.equal(r.ride.seatsAvailable, 3);
  assert.equal(r.ride.fareToman, 100000);
  assert.equal(r.ride.status, "published");
  assert.equal(r.ride.vehicle?.plateLast2, "67");
  assert.equal(JSON.stringify(r.ride).includes("34567"), false);
  assert.equal(JSON.stringify(r.ride).includes("plate_enc"), false);
  assert.equal((await listMyRides(kit.c, user.id)).length, 1);
});

test("سفر: بدون تأیید دانشجو ⇒ NOT_VERIFIED؛ مسدود ⇒ ACCOUNT_INACTIVE", async () => {
  const a = await setup({ approved: false });
  const r = await createRide(a.kit.c, a.user, rideBody(a.vehicleId));
  assert.equal(r.ok === false && r.code, "NOT_VERIFIED");
  const b = await setup();
  b.user.status = "suspended";
  assert.equal((await createRide(b.kit.c, b.user, rideBody(b.vehicleId))).ok === false, true);
});

test("سفر: اعتبارسنجی سروری کامل و مالکیت خودرو", async () => {
  const { kit, user, vehicleId } = await setup();
  const r = await createRide(kit.c, user, { vehicleId: "x", originLabel: "a", destLabel: "", date: "bad", time: "", seats: 0, fareToman: 5, notes: "09123456789" });
  assert.equal(r.ok === false && r.code === "VALIDATION" && Object.keys(r.fields).sort().join(), "date,destLabel,fareToman,notes,originLabel,vehicleId");

  const same = await createRide(kit.c, user, rideBody(vehicleId, { originLabel: "تهران", destLabel: " تهران " }));
  assert.equal(same.ok === false && same.code === "VALIDATION" && same.fields.destLabel !== undefined, true);
  const tooMany = await createRide(kit.c, user, rideBody(vehicleId, { seats: 5 })); // ظرفیت ۵ ⇒ حداکثر ۴
  assert.equal(tooMany.ok === false && tooMany.code === "VALIDATION" && tooMany.fields.seats !== undefined, true);
  const past = await createRide(kit.c, user, rideBody(vehicleId, { date: "2026-11-01" }));
  assert.equal(past.ok === false && past.code, "VALIDATION");

  // خودروی دیگران و ناموجود ⇒ همان پیام
  const other = await loginAs(kit, "09122220000");
  await updateMe(kit.c, other.user.id, { displayName: "سارا احمدی", universityId: [...kit.store.universities.keys()][0], fieldOfStudy: "پزشکی", studentNumber: "400999888" });
  kit.store.profiles.get(other.user.id)!.verificationState = "approved";
  const stolen = await createRide(kit.c, other.user, rideBody(vehicleId));
  assert.equal(stolen.ok === false && stolen.code === "VALIDATION" && stolen.fields.vehicleId, "خودرو را انتخاب کنید");
  assert.equal(kit.store.rides.size, 0);
});

test("سفر: هم‌پوشانی ۲ ساعته، سقف فعال، سقف روزانه، ثبت هم‌زمان دوتایی", async () => {
  const { kit, user, vehicleId } = await setup();
  assert.equal((await createRide(kit.c, user, rideBody(vehicleId))).ok, true);
  const near = await createRide(kit.c, user, rideBody(vehicleId, { time: "10:30" }));
  assert.equal(near.ok === false && near.code, "OVERLAP");
  assert.equal((await createRide(kit.c, user, rideBody(vehicleId, { time: "11:00" }))).ok, true); // دقیقاً ۲ ساعت
  // ثبت هم‌زمان با یک زمان ⇒ فقط یکی
  const rs = await Promise.all([1, 2, 3].map(() => createRide(kit.c, user, rideBody(vehicleId, { date: "2026-11-12", time: "09:00" }))));
  assert.equal(rs.filter((x) => x.ok).length, 1);

  // سقف روزانه ۱۰ (با فاصله‌های ۲ ساعته در روزهای مختلف تا به سقف فعال نخوریم)
  const k2 = await setup();
  let limited = 0;
  for (let i = 0; i < 12; i++) {
    const day = String(10 + (i % 28)).padStart(2, "0");
    const month = i < 20 ? "11" : "12";
    const r = await createRide(k2.kit.c, k2.user, rideBody(k2.vehicleId, { date: `2026-${month}-${day}`, time: "08:00" }));
    if (!r.ok && (r.code === "RATE_LIMITED" || r.code === "TOO_MANY_ACTIVE")) limited++;
  }
  assert.ok(limited >= 2);
  assert.ok(k2.kit.store.rides.size <= 10);
});

test("سفر: ویرایش محدود، قفل ظرفیت، لغو و پایان", async () => {
  const { kit, user, vehicleId } = await setup();
  const created = await createRide(kit.c, user, rideBody(vehicleId));
  if (!created.ok) throw new Error("setup");
  const id = created.ride.id;

  const up = await updateRide(kit.c, user.id, id, { fareToman: 120000, notes: "", seats: 2, pickupArea: "پارکینگ دانشگاه", date: "2030-01-01", driverId: "evil", status: "completed" });
  assert.equal(up.ok && [up.ride.fareToman, up.ride.notes, up.ride.seatsTotal, up.ride.pickupArea, up.ride.status, up.ride.departureAt].join("|"), "120000||2|پارکینگ دانشگاه|published|2026-11-10T05:30:00.000Z");
  assert.equal((await updateRide(kit.c, user.id, id, { fareToman: 5 })).ok === false, true);
  assert.equal((await updateRide(kit.c, user.id, id, {})).ok, false);

  kit.store.rides.get(id)!.seatsAvailable = 1; // فاز ۴: یک صندلی رزرو شده
  const locked = await updateRide(kit.c, user.id, id, { seats: 3 });
  assert.equal(locked.ok === false && locked.code, "SEATS_LOCKED");
  assert.equal((await updateRide(kit.c, user.id, id, { fareToman: 130000 })).ok, true); // قیمت آزاد است

  assert.equal((await completeRide(kit.c, user.id, id)).ok === false, true); // هنوز آغاز نشده
  const c1 = await cancelRide(kit.c, user.id, id, "کار پیش آمد\u0000");
  assert.equal(c1.ok && c1.ride.status, "cancelled");
  assert.equal(c1.ok && c1.ride.cancelReason?.includes("\u0000"), false);
  assert.equal((await cancelRide(kit.c, user.id, id, "")).ok, false); // دوباره لغو نمی‌شود
  assert.equal((await updateRide(kit.c, user.id, id, { fareToman: 140000 })).ok, false);

  const second = await createRide(kit.c, user, rideBody(vehicleId, { date: "2026-11-11" }));
  if (!second.ok) throw new Error("setup2");
  kit.clock.advance(3 * 86_400_000); // گذشت زمان حرکت
  assert.equal((await cancelRide(kit.c, user.id, second.ride.id, "")).ok, false); // پس از حرکت: فقط پایان سفر
  const done = await completeRide(kit.c, user.id, second.ride.id);
  assert.equal(done.ok && done.ride.status, "completed");
  assert.equal((await completeRide(kit.c, user.id, second.ride.id)).ok, false);
});

test("خودرو با سفر آینده قابل حذف/تغییر ظرفیت نیست", async () => {
  const { kit, user, vehicleId } = await setup();
  const r = await createRide(kit.c, user, rideBody(vehicleId));
  if (!r.ok) throw new Error("setup");
  assert.equal((await deleteVehicle(kit.c, user.id, vehicleId)).ok === false, true);
  const cap = await updateVehicle(kit.c, user.id, vehicleId, { seatCapacity: 2 });
  assert.equal(cap.ok === false && cap.code, "HAS_UPCOMING_RIDES");
  assert.equal((await updateVehicle(kit.c, user.id, vehicleId, { color: "نقره‌ای" })).ok, true); // رنگ آزاد
  await cancelRide(kit.c, user.id, r.ride.id, "");
  assert.equal((await deleteVehicle(kit.c, user.id, vehicleId)).ok, true);
});

test("سفر: دسترسی (IDOR) — غیرراننده ۴۰۴ و هیچ تغییری ندارد", async () => {
  const { kit, user, vehicleId } = await setup();
  const r = await createRide(kit.c, user, rideBody(vehicleId));
  if (!r.ok) throw new Error("setup");
  const other = await loginAs(kit, "09125550000");
  assert.equal(await getMyRide(kit.c, other.user.id, r.ride.id), null);
  assert.equal((await cancelRide(kit.c, other.user.id, r.ride.id, "")).ok === false, true);
  assert.equal((await updateRide(kit.c, other.user.id, r.ride.id, { fareToman: 10000 })).ok === false, true);
  assert.equal((await listMyRides(kit.c, other.user.id)).length, 0);
  assert.equal(kit.store.rides.get(r.ride.id)!.status, "published");
  assert.equal(kit.store.rides.get(r.ride.id)!.fareToman, 100000);
});

// ---------- HTTP ----------
const J = (url: string, method: string, body: unknown, cookie?: string) =>
  new Request(ORIGIN + url, { method, headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

test("HTTP: جریان کامل خودرو و سفر + کدهای وضعیت و عدم افشا", async () => {
  const { kit, cookie, vehicleId, user } = await setup();
  void kit;
  assert.equal((await vehiclesRoute.GET(new Request(ORIGIN + "/api/vehicles"))).status, 401);
  assert.equal((await ridesRoute.POST(J("/api/rides", "POST", rideBody(vehicleId)))).status, 401);
  assert.equal((await ridesRoute.POST(new Request(ORIGIN + "/api/rides", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", cookie }, body: JSON.stringify(rideBody(vehicleId)) }))).status, 403);

  const vs = await (await vehiclesRoute.GET(new Request(ORIGIN + "/api/vehicles", { headers: { cookie } }))).json();
  assert.equal(vs.vehicles[0].plate, "12 ب 345 - 67");
  const badV = await vehiclesRoute.POST(J("/api/vehicles", "POST", vehicleBody({ plate: "x" }), cookie));
  assert.equal(badV.status, 400);
  assert.ok((await badV.json()).error.fields.plate);

  const res = await ridesRoute.POST(J("/api/rides", "POST", { ...rideBody(vehicleId), driverId: "evil", status: "completed", seatsAvailable: 99 }, cookie));
  assert.equal(res.status, 201);
  const { ride } = await res.json();
  assert.equal(ride.status, "published");
  assert.equal(kit.store.rides.get(ride.id)!.driverId, user.id);
  assert.equal(kit.store.rides.get(ride.id)!.seatsAvailable, 3);
  assert.equal((await ridesRoute.POST(J("/api/rides", "POST", rideBody(vehicleId, { time: "10:00" }), cookie))).status, 409);
  assert.equal((await ridesRoute.POST(J("/api/rides", "POST", rideBody(vehicleId, { fareToman: 1 }), cookie))).status, 400);

  const got = await rideIdRoute.GET(new Request(ORIGIN + `/api/rides/${ride.id}`, { headers: { cookie } }), ctx(ride.id));
  assert.equal(got.status, 200);
  assert.equal((await got.text()).includes("34567"), false);
  const other = await loginAs(kit, "09126660000");
  const pub = await rideIdRoute.GET(new Request(ORIGIN + `/api/rides/${ride.id}`, { headers: { cookie: other.cookie } }), ctx(ride.id));
  assert.equal(pub.status, 200); // فاز ۴: سفر باز عمومی است…
  const pubText = await pub.text();
  assert.equal(pubText.includes("34567") || pubText.includes("driverId") || pubText.includes("09121110000"), false); // …اما بدون پلاک/شناسه/موبایل
  assert.equal((await cancelRoute.POST(J(`/api/rides/${ride.id}/cancel`, "POST", {}, other.cookie), ctx(ride.id))).status, 404);
  assert.equal((await rideIdRoute.GET(new Request(ORIGIN + "/api/rides/zzz", { headers: { cookie } }), ctx("zzz"))).status, 404);
  assert.equal((await rideIdRoute.PATCH(J(`/api/rides/${ride.id}`, "PATCH", { fareToman: 150000 }, cookie), ctx(ride.id))).status, 200);
  assert.equal((await completeRoute.POST(J(`/api/rides/${ride.id}/complete`, "POST", {}, cookie), ctx(ride.id))).status, 409);
  const cancel = await cancelRoute.POST(new Request(ORIGIN + `/api/rides/${ride.id}/cancel`, { method: "POST", headers: { origin: ORIGIN, cookie } }), ctx(ride.id));
  assert.equal(cancel.status, 200);
  assert.equal((await vehicleIdRoute.DELETE(J(`/api/vehicles/${vehicleId}`, "DELETE", undefined, other.cookie), ctx(vehicleId))).status, 404);
  assert.equal((await vehicleIdRoute.DELETE(J(`/api/vehicles/${vehicleId}`, "DELETE", undefined, cookie), ctx(vehicleId))).status, 200);
});
export type { TestKit };
