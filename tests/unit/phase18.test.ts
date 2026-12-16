import test from "node:test";
import assert from "node:assert/strict";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { createRide } from "../../server/rides/service";
import { createRequest, decideRequest } from "../../server/requests/service";
import { listMyNotifications } from "../../server/notifications/service";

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
  const other = await student(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const v = await createVehicle(kit.c, driver.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, driver.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000 });
  if (!r.ok) throw new Error("ride");
  return { kit, driver, p1, other, rideId: r.ride.id };
}

test("رد درخواست: دلیل اختیاری؛ با دلیل به مسافر نشان داده می‌شود؛ شماره/لینک در دلیل رد می‌شود", async () => {
  const { kit, driver, p1, rideId } = await world();
  const a = await createRequest(kit.c, p1.user, rideId, { seats: 1 });
  if (!a.ok) throw new Error("setup");
  const bad = await decideRequest(kit.c, driver.user, a.request.id, "reject", "زنگ بزن 09123456789");
  assert.ok(!bad.ok && bad.code === "VALIDATION");
  const link = await decideRequest(kit.c, driver.user, a.request.id, "reject", "t.me/abc");
  assert.ok(!link.ok && link.code === "VALIDATION");
  const long = await decideRequest(kit.c, driver.user, a.request.id, "reject", "ا".repeat(121));
  assert.ok(!long.ok && long.code === "VALIDATION");
  assert.equal((await kit.store.getRequest(a.request.id))!.status, "pending"); // خطای اعتبارسنجی چیزی را عوض نکرد
  const ok = await decideRequest(kit.c, driver.user, a.request.id, "reject", "برنامه‌ام عوض شد");
  assert.ok(ok.ok);
  const n = (await listMyNotifications(kit.c, p1.user.id)).notifications[0]!;
  assert.equal(n.kind, "request_rejected");
  assert.match(n.text, /دلیل: برنامه‌ام عوض شد/);
});

test("رد درخواست بدون دلیل: پیام کلی بدون «دلیل»", async () => {
  const { kit, driver, p1, rideId } = await world();
  const a = await createRequest(kit.c, p1.user, rideId, {});
  if (!a.ok) throw new Error("setup");
  assert.ok((await decideRequest(kit.c, driver.user, a.request.id, "reject")).ok);
  const n = (await listMyNotifications(kit.c, p1.user.id)).notifications[0]!;
  assert.equal(n.kind, "request_rejected");
  assert.ok(!n.text.includes("دلیل"));
});

test("برداشتن مسافر تأییدشده: صندلی آزاد، شرکت‌کننده حذف، اعلان با دلیل اختیاری، درخواست دوباره ممنوع", async () => {
  const { kit, driver, p1, rideId } = await world();
  const a = await createRequest(kit.c, p1.user, rideId, { seats: 2 });
  if (!a.ok) throw new Error("setup");
  assert.ok((await decideRequest(kit.c, driver.user, a.request.id, "accept")).ok);
  assert.equal((await kit.store.getRide(rideId))!.seatsAvailable, 1);
  assert.ok(await kit.store.getParticipant(rideId, p1.user.id));

  const r = await decideRequest(kit.c, driver.user, a.request.id, "reject", "هماهنگی نشد");
  assert.ok(r.ok && r.request.status === "rejected");
  assert.equal((await kit.store.getRide(rideId))!.seatsAvailable, 3); // صندلی‌ها برگشت
  assert.equal((await kit.store.listParticipants(rideId)).length, 0);
  const n = (await listMyNotifications(kit.c, p1.user.id)).notifications[0]!;
  assert.equal(n.kind, "request_removed");
  assert.match(n.text, /شما را از این سفر برداشت.*دلیل: هماهنگی نشد/);

  // دوباره برداشتن ⇒ حالت نامعتبر؛ درخواست مجدد همان مسافر ⇒ DECLINED
  const again = await decideRequest(kit.c, driver.user, a.request.id, "reject");
  assert.ok(!again.ok && again.code === "INVALID_STATE");
  const re = await createRequest(kit.c, p1.user, rideId, {});
  assert.ok(!re.ok && re.code === "DECLINED");
});

test("برداشتن مسافر بدون دلیل ممکن است؛ غیرراننده ⇒ ۴۰۴ و هیچ تغییری ندارد", async () => {
  const { kit, driver, p1, other, rideId } = await world();
  const a = await createRequest(kit.c, p1.user, rideId, {});
  if (!a.ok) throw new Error("setup");
  assert.ok((await decideRequest(kit.c, driver.user, a.request.id, "accept")).ok);
  const idor = await decideRequest(kit.c, other.user, a.request.id, "reject");
  assert.ok(!idor.ok && idor.code === "NOT_FOUND");
  assert.equal((await kit.store.getRequest(a.request.id))!.status, "accepted");
  assert.ok((await decideRequest(kit.c, driver.user, a.request.id, "reject")).ok);
  const n = (await listMyNotifications(kit.c, p1.user.id)).notifications[0]!;
  assert.equal(n.kind, "request_removed");
  assert.ok(!n.text.includes("دلیل"));
  // مسافر دیگری که رد نشده هنوز می‌تواند درخواست بدهد
  assert.ok((await createRequest(kit.c, other.user, rideId, {})).ok);
});

test("UI راننده: دلیل اختیاری و دکمه‌ی «برداشتن از سفر»؛ مسیر رد دلیل را می‌پذیرد", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = join(__dirname, "..", "..");
  const panels = readFileSync(join(root, "components/rides/RidePanels.tsx"), "utf8");
  assert.match(panels, /دلیل \(اختیاری\)/);
  assert.match(panels, /برداشتن از سفر/);
  assert.match(readFileSync(join(root, "app/api/requests/[id]/reject/route.ts"), "utf8"), /body\?\.reason/);
});
