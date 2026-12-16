import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe, getMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { createRide } from "../../server/rides/service";
import { createRequest, decideRequest } from "../../server/requests/service";
import { getRideDetail, searchPublicRides } from "../../server/rides/public";
import { validateNationalId, validateGender } from "../../lib/validation";
import { parseSeatChoices, offeredSeats, joinSeats, splitSeats } from "../../lib/rides/seats";
import { parseSearchParams } from "../../lib/validation/search";

const root = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(root, p), "utf8");

/** کد ملی معتبر ساختگی با رقم کنترل درست */
function nid(base9: string): string {
  const sum = base9.split("").reduce((a, d, i) => a + Number(d) * (10 - i), 0);
  const r = sum % 11;
  return base9 + String(r < 2 ? r : 11 - r);
}

async function student(kit: TestKit, uni: string, phone: string, name: string, num: string, extra: Record<string, unknown> = {}) {
  const w = await loginAs(kit, phone);
  const r = await updateMe(kit.c, w.user.id, { displayName: name, universityId: uni, fieldOfStudy: "مهندسی", studentNumber: num, ...extra });
  if (!r.ok) throw new Error("profile " + JSON.stringify(r));
  kit.store.profiles.get(w.user.id)!.verificationState = "approved";
  return w;
}

async function world() {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const driverF = await student(kit, uni, "09121110000", "مریم صادقی", "400000001", { gender: "female", nationalId: nid("123456789") });
  const driverM = await student(kit, uni, "09124440000", "علی رضایی", "400000004", { gender: "male" });
  const pF = await student(kit, uni, "09122220000", "سارا احمدی", "400000002", { gender: "female" });
  const pM = await student(kit, uni, "09123330000", "رضا کریمی", "400000003", { gender: "male" });
  const pU = await student(kit, uni, "09125550000", "بدون جنسیت", "400000005");
  const veh = async (d: typeof driverF) => {
    const v = await createVehicle(kit.c, d.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
    if (!v.ok) throw new Error("vehicle");
    return v.vehicle.id;
  };
  return { kit, uni, driverF, driverM, pF, pM, pU, vF: await veh(driverF), vM: await veh(driverM) };
}

test("کد ملی: ده رقم با رقم کنترل؛ ارقام فارسی؛ تکراری‌ها و غلط‌ها رد می‌شوند", () => {
  const good = nid("001234567");
  assert.ok(validateNationalId(good).ok);
  assert.ok(validateNationalId(good.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!)).ok);
  assert.ok(!validateNationalId("1111111111").ok);
  assert.ok(!validateNationalId(good.slice(0, 9) + String((Number(good[9]) + 1) % 10)).ok);
  assert.ok(!validateNationalId("12345").ok && !validateNationalId(undefined).ok && !validateNationalId("abcdefghij").ok);
  assert.deepEqual(validateGender(""), { ok: true, value: null });
  assert.deepEqual(validateGender("female"), { ok: true, value: "female" });
  assert.ok(!validateGender("x").ok);
});

test("پروفایل: کد ملی رمزنگاری و ماسک‌شده؛ یکتا؛ نبودنش مقدار قبلی را حفظ می‌کند؛ جنسیت اختیاری", async () => {
  const { kit, uni, driverF } = await world();
  const me = await getMe(kit.c, driverF.user.id);
  assert.equal(me!.profile!.gender, "female");
  assert.match(me!.profile!.nationalIdMasked!, /^•{7}\d{3}$/);
  const stored = kit.store.profiles.get(driverF.user.id)!;
  assert.ok(stored.nationalIdEnc && !stored.nationalIdEnc.includes("123456789"));
  assert.ok(stored.nationalIdHash && stored.nationalIdHash.length >= 32);
  // ویرایش بدون کد ملی ⇒ قبلی می‌ماند
  const again = await updateMe(kit.c, driverF.user.id, { displayName: "مریم صادقی", universityId: uni, fieldOfStudy: "مهندسی", studentNumber: "400000001" });
  assert.ok(again.ok);
  assert.equal(kit.store.profiles.get(driverF.user.id)!.nationalIdHash, stored.nationalIdHash);
  assert.equal(kit.store.profiles.get(driverF.user.id)!.gender, "female");
  // همان کد ملی برای حساب دیگر ⇒ NATIONAL_ID_TAKEN
  const other = await loginAs(kit, "09126660000");
  const dup = await updateMe(kit.c, other.user.id, { displayName: "کس دیگر", universityId: uni, fieldOfStudy: "مهندسی", studentNumber: "400000009", nationalId: nid("123456789") });
  assert.ok(!dup.ok && dup.code === "NATIONAL_ID_TAKEN");
  // کد ملی غلط و جنسیت نامعتبر ⇒ خطای فیلد
  const bad = await updateMe(kit.c, other.user.id, { displayName: "کس دیگر", universityId: uni, fieldOfStudy: "مهندسی", studentNumber: "400000009", nationalId: "1234567890", gender: "?" });
  assert.ok(!bad.ok && bad.code === "VALIDATION" && bad.fields.nationalId && bad.fields.gender);
  // کد ملی هرگز در متن ساده در نمای کاربر نیست
  assert.ok(!JSON.stringify(me).includes("123456789"));
});

test("سفر ویژه‌ی بانوان: فقط راننده‌ی خانم می‌سازد؛ فقط مسافر خانم درخواست می‌دهد؛ فیلتر و نشان", async () => {
  const { kit, driverF, driverM, pF, pM, pU, vF, vM } = await world();
  const base = { originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000 };
  const male = await createRide(kit.c, driverM.user, { ...base, vehicleId: vM, womenOnly: true });
  assert.ok(!male.ok && male.code === "VALIDATION" && male.fields.womenOnly);
  const w = await createRide(kit.c, driverF.user, { ...base, vehicleId: vF, womenOnly: true, economy: true });
  assert.ok(w.ok);
  const plain = await createRide(kit.c, driverM.user, { ...base, vehicleId: vM, time: "15:00" });
  assert.ok(plain.ok);
  if (!w.ok || !plain.ok) return;

  const m = await createRequest(kit.c, pM.user, w.ride.id, {});
  assert.ok(!m.ok && m.code === "WOMEN_ONLY");
  const u = await createRequest(kit.c, pU.user, w.ride.id, {});
  assert.ok(!u.ok && u.code === "WOMEN_ONLY");
  assert.ok((await createRequest(kit.c, pF.user, w.ride.id, {})).ok);
  assert.ok((await createRequest(kit.c, pM.user, plain.ride.id, {})).ok); // سفر عادی برای همه

  const d = await getRideDetail(kit.c, w.ride.id, pM.user);
  assert.ok(d && d.womenOnly && d.economy && d.viewer.cannotRequest === "WOMEN_ONLY");
  assert.equal((await getRideDetail(kit.c, w.ride.id, pF.user))!.viewer.cannotRequest, "HAS_REQUEST");

  const all = await searchPublicRides(kit.c, new URLSearchParams());
  assert.ok(all.ok && all.total === 2);
  const onlyW = await searchPublicRides(kit.c, new URLSearchParams("women=1"));
  assert.ok(onlyW.ok && onlyW.total === 1 && onlyW.rides[0]!.womenOnly && onlyW.rides[0]!.economy);
  const onlyE = await searchPublicRides(kit.c, new URLSearchParams("economy=1"));
  assert.ok(onlyE.ok && onlyE.total === 1);
  const both = await searchPublicRides(kit.c, new URLSearchParams("women=1&economy=1"));
  assert.ok(both.ok && both.total === 1 && both.counts.all === 1);
});

test("سفر اقتصادی: علامت راننده؛ پیش‌فرض خاموش؛ پارامترهای جستجو", async () => {
  const { kit, driverM, vM } = await world();
  const base = { vehicleId: vM, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", seats: 3, fareToman: 100000 };
  const a = await createRide(kit.c, driverM.user, { ...base, time: "09:00" });
  const b = await createRide(kit.c, driverM.user, { ...base, time: "14:00", economy: true });
  assert.ok(a.ok && b.ok);
  const r = await searchPublicRides(kit.c, new URLSearchParams("economy=1"));
  assert.ok(r.ok && r.total === 1 && r.rides[0]!.economy);
  const p = parseSearchParams(new URLSearchParams("women=1&economy=1"));
  assert.ok(p.ok && p.value.womenOnly === true && p.value.economyOnly === true);
  const none = parseSearchParams(new URLSearchParams("women=0"));
  assert.ok(none.ok && none.value.womenOnly === undefined);
});

test("صندلی: چیدمان و تجزیه‌ی ورودی (تعداد برابر، یکتا، فقط عرضه‌شده‌ها)", () => {
  assert.equal(offeredSeats(2).length, 4, "هر چهار صندلی، از جمله عقب وسط، همیشه قابل انتخاب است");
  assert.ok(offeredSeats(1).includes("rear_middle"));
  assert.deepEqual(offeredSeats(0), []);
  assert.deepEqual(parseSeatChoices(undefined, 1, 3), { ok: true, seats: [] });
  assert.deepEqual(parseSeatChoices([], 1, 3), { ok: true, seats: [] });
  assert.deepEqual(parseSeatChoices(["front"], 1, 3), { ok: true, seats: ["front"] });
  assert.equal(parseSeatChoices(["front", "front"], 2, 3).ok, false); // تکراری
  assert.equal(parseSeatChoices(["front"], 2, 3).ok, false); // تعداد نابرابر
  assert.equal(parseSeatChoices(["rear_middle"], 1, 2).ok, true); // عقب وسط همیشه مجاز است
  assert.equal(parseSeatChoices(["trunk"], 1, 3).ok, false);
  assert.equal(parseSeatChoices("front", 1, 3).ok, false);
  assert.equal(joinSeats([]), null);
  assert.deepEqual(splitSeats(joinSeats(["front", "rear_left"])), ["front", "rear_left"]);
  assert.deepEqual(splitSeats("front,evil,rear_left"), ["front", "rear_left"]);
});

test("صندلی انتخابی: ثبت با درخواست؛ برای راننده دیده می‌شود؛ تأییدشده برای دیگران اشغال؛ تداخل ⇒ SEAT_TAKEN", async () => {
  const { kit, driverM, pF, pM, pU, vM } = await world();
  const r = await createRide(kit.c, driverM.user, { vehicleId: vM, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000 });
  if (!r.ok) throw new Error("ride");
  const bad = await createRequest(kit.c, pF.user, r.ride.id, { seats: 1, seatChoices: ["trunk"] });
  assert.ok(!bad.ok && bad.code === "VALIDATION" && bad.fields.seatChoices);

  const a = await createRequest(kit.c, pF.user, r.ride.id, { seats: 1, seatChoices: ["front"] });
  const b = await createRequest(kit.c, pM.user, r.ride.id, { seats: 1, seatChoices: ["front"] }); // pending ⇒ هنوز اشغال نیست
  assert.ok(a.ok && b.ok);
  if (!a.ok || !b.ok) return;
  assert.deepEqual(a.request.seatChoices, ["front"]);

  assert.ok((await decideRequest(kit.c, driverM.user, a.request.id, "accept")).ok);
  const d = await getRideDetail(kit.c, r.ride.id, pU.user);
  assert.deepEqual(d!.seatMap.map((s) => [s.id, s.taken]), [["front", true], ["rear_right", false], ["rear_left", false], ["rear_middle", false]]);
  // تأیید درخواست هم‌صندلی ⇒ ممنوع؛ درخواست تازه روی صندلی اشغال ⇒ SEAT_TAKEN
  const conflict = await decideRequest(kit.c, driverM.user, b.request.id, "accept");
  assert.ok(!conflict.ok && conflict.code === "INVALID_STATE");
  const taken = await createRequest(kit.c, pU.user, r.ride.id, { seats: 1, seatChoices: ["front"] });
  assert.ok(!taken.ok && taken.code === "SEAT_TAKEN");
  assert.ok((await createRequest(kit.c, pU.user, r.ride.id, { seats: 1, seatChoices: ["rear_left"] })).ok);
  // برداشتن مسافر ⇒ صندلی دوباره آزاد
  assert.ok((await decideRequest(kit.c, driverM.user, a.request.id, "reject")).ok);
  assert.equal((await getRideDetail(kit.c, r.ride.id, pU.user))!.seatMap[0]!.taken, false);
});

test("UI فاز ۱۹: فرم پروفایل (کد ملی/جنسیت)، ثبت سفر (اقتصادی/بانوان)، فیلتر جستجو، نقشه‌ی صندلی، نشان‌ها", () => {
  const form = src("components/auth/OnboardingForm.tsx");
  assert.match(form, /label="کد ملی"/);
  assert.match(form, /label="جنسیت"/);
  const wiz = src("components/rides/RideWizard.tsx");
  assert.match(wiz, /سفر اقتصادی/);
  assert.match(wiz, /ویژه بانوان/);
  const flt = src("components/rides/SearchFilters.tsx");
  assert.match(flt, /name="women"/);
  assert.match(flt, /name="economy"/);
  assert.match(src("components/rides/RidePanels.tsx"), /<SeatPicker/);
  assert.match(src("components/rides/RideCardView.tsx"), /ویژه بانوان/);
  assert.match(src("app/rides/[id]/page.tsx"), /seatMap=\{ride\.seatMap\}/);
});

test("طرح پایگاه‌داده‌ی فاز ۱۹: ستون‌های تهی‌پذیر/پیش‌فرض‌دار (حساب‌های قبلی بدون تغییر)", () => {
  const s = src("server/db/schema.ts");
  assert.match(s, /gender: text\("gender"\)/);
  assert.match(s, /nationalIdEnc: text\("national_id_enc"\)/);
  assert.match(s, /nationalIdHash: text\("national_id_hash"\)/);
  assert.match(s, /womenOnly: boolean\("women_only"\)\.notNull\(\)\.default\(false\)/);
  assert.match(s, /isEconomy: boolean\("is_economy"\)\.notNull\(\)\.default\(false\)/);
  assert.match(s, /seatChoices: text\("seat_choices"\)/);
  assert.match(s, /student_profiles_national_id_uq/);
});
