import test from "node:test";
import assert from "node:assert/strict";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { createRide } from "../../server/rides/service";
import { createRequest, listRequestsForDriver } from "../../server/requests/service";
import { getPublicStudentProfile } from "../../server/users/student-profile";
import { lookupPoint } from "../../lib/map/gazetteer";
import { fitView, worldPx } from "../../lib/map/osm";
import { mapConfigFromSource } from "../../lib/map";
import { validateEnv } from "../../lib/env";
import { readFileSync } from "node:fs";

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
  const pass = await student(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const stranger = await student(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const v = await createVehicle(kit.c, driver.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, driver.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000 });
  if (!r.ok) throw new Error("ride");
  return { kit, driver, pass, stranger, rideId: r.ride.id };
}

test("نمایه‌ی دانشجو: مهمان و غریبه ۴۰۴؛ صاحب، و راننده‌ی دارای درخواست مجازند", async () => {
  const { kit, driver, pass, stranger, rideId } = await world();
  assert.equal(await getPublicStudentProfile(kit.c, null, pass.user.id), null);
  assert.equal(await getPublicStudentProfile(kit.c, stranger.user.id, pass.user.id), null, "مسافر عادی دیگران را نمی‌بیند");
  assert.equal(await getPublicStudentProfile(kit.c, driver.user.id, pass.user.id), null, "هنوز درخواستی نیامده");
  const own = await getPublicStudentProfile(kit.c, pass.user.id, pass.user.id);
  assert.ok(own && own.isSelf && own.firstName === "سارا");
  assert.ok(await createRequest(kit.c, pass.user, rideId, {}).then((r) => r.ok));
  const seen = await getPublicStudentProfile(kit.c, driver.user.id, pass.user.id);
  assert.ok(seen && !seen.isSelf);
  assert.equal(await getPublicStudentProfile(kit.c, stranger.user.id, pass.user.id), null);
  assert.equal(await getPublicStudentProfile(kit.c, pass.user.id, "not-a-uuid"), null);
});

test("نمایه‌ی راننده برای هر کاربر واردشده باز است؛ داده‌ی حساس در خروجی نیست", async () => {
  const { kit, driver, stranger } = await world();
  const p = await getPublicStudentProfile(kit.c, stranger.user.id, driver.user.id);
  assert.ok(p);
  const json = JSON.stringify(p);
  assert.ok(!json.includes("09121110000") && !json.includes("400000001") && !json.includes("nationalId"));
  assert.equal(p!.rating.avg, null);
  assert.deepEqual(p!.reviews, []);
});

test("لیست درخواست‌های راننده شناسه‌ی مسافر را برای لینک نمایه دارد", async () => {
  const { kit, driver, pass, rideId } = await world();
  await createRequest(kit.c, pass.user, rideId, {});
  const list = await listRequestsForDriver(kit.c, driver.user.id, rideId);
  assert.equal(list![0]!.passenger.id, pass.user.id);
});

test("گازتیر: شهر و مکان‌های سمنان", () => {
  assert.deepEqual(lookupPoint("تهران"), { lat: 35.6892, lng: 51.389 });
  const a = lookupPoint("خوابگاه فرزانگان، سمنان")!;
  const b = lookupPoint("میدان مشاهیر، سمنان")!;
  const c = lookupPoint("سمنان")!;
  assert.ok(a && b && c);
  assert.notDeepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.equal(lookupPoint("جایی نامعلوم"), null);
  assert.deepEqual(lookupPoint("خوابگاه فرزانگان"), null, "بدون نام شهر حدس نمی‌زنیم");
});

test("ریاضی کاشی: نقطه‌ها داخل کادر و کاشی‌ها پوشش‌دهنده", () => {
  const a = lookupPoint("سمنان")!, b = lookupPoint("تهران")!;
  const v = fitView(a, b, 640, 320);
  for (const p of [v.origin, v.dest]) assert.ok(p.x >= 0 && p.x <= 640 && p.y >= 0 && p.y <= 320);
  assert.ok(v.tiles.length >= 1 && v.tiles.every((t) => /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/.test(t.src)));
  const s = lookupPoint("خوابگاه فرزانگان، سمنان")!, t = lookupPoint("میدان مشاهیر، سمنان")!;
  assert.ok(fitView(s, t, 640, 320).z > v.z, "مسیر کوتاه‌تر ⇒ زوم بیشتر");
  assert.ok(Math.abs(worldPx({ lat: 0, lng: 0 }, 0).x - 128) < 1e-6);
});

test("MAP_PROVIDER=osm بدون کلید فعال می‌شود؛ مقدار نامعتبر همچنان خطا", () => {
  assert.deepEqual(mapConfigFromSource({ MAP_PROVIDER: "osm" }), { mode: "osm", webKey: null });
  assert.deepEqual(mapConfigFromSource({ MAP_PROVIDER: "none" }), { mode: "schematic", webKey: null });
  const base = { APP_ENV: "local", APP_URL: "http://localhost:3000", DATABASE_URL: "postgres://u:p@127.0.0.1:5432/d", SESSION_PEPPER: "local-dev-session-pepper-123456", OTP_PEPPER: "local-dev-otp-pepper-123456", FIELD_ENCRYPTION_KEY: "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=", STORAGE_PROVIDER: "local", SMS_PROVIDER: "mock", CRON_SECRET: "local-test-secret-123456" };
  assert.equal(validateEnv({ ...base, MAP_PROVIDER: "osm" }).mapProvider, "osm");
  assert.throws(() => validateEnv({ ...base, MAP_PROVIDER: "google" }));
});

test("صفحه‌ی نمایه noindex و پویاست؛ نقشه‌ی OSM بدون کتابخانه و بدون document.cookie", () => {
  const page = readFileSync("app/students/[id]/page.tsx", "utf8");
  assert.match(page, /force-dynamic/);
  assert.match(page, /index: false/);
  const osm = readFileSync("components/map/OsmMap.tsx", "utf8");
  assert.ok(!/from "leaflet"|document\.cookie|dangerouslySetInnerHTML/.test(osm));
  assert.match(osm, /openstreetmap\.org\/copyright/);
});

test("فاز ۲۱: جنسیت اجباری در API؛ شماره‌ی پنهان‌شده دست‌نخورده می‌ماند؛ عقب وسط همیشه هست", async () => {
  const { kit, pass } = await world();
  const profile = (await kit.store.getProfile(pass.user.id))!;
  const me = (await import("../../server/users/profile")).getMe;
  const base = { displayName: "سارا احمدی", universityId: profile.universityId, fieldOfStudy: "مهندسی" };
  const m = (await me(kit.c, pass.user.id))!;
  const masked = m.profile!.studentNumberMasked;
  // بدون جنسیت ⇒ در مسیر API خطا
  const noG = await updateMe(kit.c, pass.user.id, { ...base, studentNumber: masked }, { requireGender: true });
  assert.ok(!noG.ok && noG.code === "VALIDATION" && noG.fields.gender);
  const ok = await updateMe(kit.c, pass.user.id, { ...base, studentNumber: masked, gender: "female" }, { requireGender: true });
  assert.ok(ok.ok);
  // شماره‌ی پنهان‌شده ⇒ همان شماره‌ی قبلی (تأیید دانشجویی پاک نمی‌شود)
  assert.equal((await kit.store.getProfile(pass.user.id))!.studentNumberHash, profile.studentNumberHash);
  assert.equal((await me(kit.c, pass.user.id))!.profile!.studentNumberMasked, masked);
  assert.equal((await me(kit.c, pass.user.id))!.onboardingComplete, true);
  const { offeredSeats } = await import("../../lib/rides/seats");
  assert.ok(offeredSeats(3).includes("rear_middle"));
});
