import { makeKit, loginAs, seedUniversity } from "../helpers/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { createRide } from "../../server/rides/service";
import { uuidv7 } from "../../server/lib/uuid7";
import type { ReviewRecord, RideRecord } from "../../server/auth/ports";

/** یک راننده با چند سفر آینده (مبدأ/مقصد داده‌شده)، و اختیاری N نظر واقعی (امتیاز ۵) از N مسافر روی سفرهای پایان‌یافته */
export async function makeTestContainer(routes: Array<[string, string]>, opts: { reviews?: number } = {}) {
  const kit = makeKit();
  const uni = await seedUniversity(kit);
  const d = await loginAs(kit, "09121110000");
  await updateMe(kit.c, d.user.id, { displayName: "علی رضایی", universityId: uni, fieldOfStudy: "مهندسی", studentNumber: "400000001" });
  kit.store.profiles.get(d.user.id)!.verificationState = "approved";
  const v = await createVehicle(kit.c, d.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  for (const [i, [o, t]] of routes.entries()) {
    const day = String(10 + i * 3).padStart(2, "0");
    const r = await createRide(kit.c, d.user, { vehicleId: v.vehicle.id, originLabel: o, destLabel: t, date: `2026-11-${day}`, time: "09:00", seats: 3, fareToman: 100000 });
    if (!r.ok) throw new Error("ride " + JSON.stringify(r));
  }
  const NAMES = ["الف", "ب", "پ"];
  for (let i = 0; i < (opts.reviews ?? 0); i++) {
    const p = await loginAs(kit, `0912222000${i}`);
    await updateMe(kit.c, p.user.id, { displayName: `مسافر${NAMES[i]} نمونه`, universityId: uni, fieldOfStudy: "مهندسی", studentNumber: `40000010${i}` });
    const when = new Date(kit.c.now().getTime() - (3 + i) * 86_400_000);
    const ride: RideRecord = {
      id: uuidv7(), driverId: d.user.id, vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", pickupArea: null, departureAt: when, departureTz: "Asia/Tehran",
      seatsTotal: 3, seatsAvailable: 2, fareToman: 100000, notes: null, pickupDetails: null, status: "completed", cancelReason: null, completedAt: new Date(when.getTime() + 3_600_000), createdAt: new Date(when.getTime() - 86_400_000),
    };
    const out = await kit.store.createRideChecked(ride, { minGapMs: 0, maxActive: 999, now: kit.c.now() });
    if (!out.ok) throw new Error("past ride " + out.code);
    const review: ReviewRecord = { id: uuidv7(), rideId: ride.id, reviewerId: p.user.id, revieweeId: d.user.id, rating: 5, comment: "راننده‌ی خوش‌برخورد و وقت‌شناس بود", status: "visible", createdAt: new Date(when.getTime() + 7_200_000) };
    await kit.store.createReview(review);
  }
  return { c: kit.c, close: async () => {} };
}
