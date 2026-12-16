import { uuidv7 } from "../lib/uuid7";
import { notify } from "../notifications/service";
import { RIDE_TZ } from "../../lib/calendar";
import { isUuid } from "../../lib/validation";
import { RIDE_POLICY, validateDeparture, validateFare, validateNotes, validatePlaceLabel, validateSeats } from "../../lib/validation/rides";
import type { Container } from "../auth/context";
import type { RideRecord, UserRecord, VehicleRecord } from "../auth/ports";

/** نمای سفر برای راننده‌ی سفر. هیچ پلاک کاملی در آن نیست (فقط دو رقم آخر). */
export interface RideView {
  id: string;
  status: RideRecord["status"];
  originLabel: string;
  destLabel: string;
  pickupArea: string | null;
  departureAt: string;
  seatsTotal: number;
  seatsAvailable: number;
  fareToman: number;
  notes: string | null;
  pickupDetails: string | null;
  cancelReason: string | null;
  vehicle: { id: string; makeModel: string; color: string; category: VehicleRecord["category"]; plateLast2: string } | null;
  createdAt: string;
}

async function toView(c: Container, r: RideRecord): Promise<RideView> {
  const v = await c.store.getVehicle(r.vehicleId);
  return {
    id: r.id,
    status: r.status,
    originLabel: r.originLabel,
    destLabel: r.destLabel,
    pickupArea: r.pickupArea,
    departureAt: r.departureAt.toISOString(),
    seatsTotal: r.seatsTotal,
    seatsAvailable: r.seatsAvailable,
    fareToman: r.fareToman,
    notes: r.notes,
    pickupDetails: r.pickupDetails,
    cancelReason: r.cancelReason,
    vehicle: v ? { id: v.id, makeModel: v.makeModel, color: v.color, category: v.category, plateLast2: v.plateLast2 } : null,
    createdAt: r.createdAt.toISOString(),
  };
}

export type CreateRideResult =
  | { ok: true; ride: RideView }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> }
  | { ok: false; code: "NOT_VERIFIED" | "RATE_LIMITED" | "OVERLAP" | "TOO_MANY_ACTIVE" | "ACCOUNT_INACTIVE" };

const sameLabel = (a: string, b: string) => a.replace(/[\s‌]/g, "") === b.replace(/[\s‌]/g, "");

/** ثبت سفر — همه‌ی قواعد در سرور اعمال می‌شود (کلاینت فقط راهنماست). */
export async function createRide(c: Container, user: UserRecord, input: unknown): Promise<CreateRideResult> {
  if (user.status !== "active") return { ok: false, code: "ACCOUNT_INACTIVE" };
  const profile = await c.store.getProfile(user.id);
  if (!profile || profile.verificationState !== "approved") return { ok: false, code: "NOT_VERIFIED" };

  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  const origin = validatePlaceLabel(b.originLabel, "مبدأ");
  const dest = validatePlaceLabel(b.destLabel, "مقصد");
  if (!origin.ok) fields.originLabel = origin.error;
  if (!dest.ok) fields.destLabel = dest.error;
  if (origin.ok && dest.ok && sameLabel(origin.value, dest.value)) fields.destLabel = "مبدأ و مقصد نمی‌توانند یکسان باشند";
  let pickup: string | null = null;
  if (b.pickupArea !== undefined && b.pickupArea !== null && b.pickupArea !== "") {
    const p = validatePlaceLabel(b.pickupArea, "محل سوار شدن");
    p.ok ? (pickup = p.value) : (fields.pickupArea = p.error);
  }
  let details: string | null = null;
  if (b.pickupDetails !== undefined) {
    const d = validateNotes(b.pickupDetails, 200);
    d.ok ? (details = d.value) : (fields.pickupDetails = d.error);
  }
  const dep = validateDeparture({ date: b.date, time: b.time }, c.now());
  if (!dep.ok) fields[typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date.trim()) ? "time" : "date"] = dep.error;
  const fare = validateFare(b.fareToman);
  if (!fare.ok) fields.fareToman = fare.error;
  const notes = validateNotes(b.notes);
  if (!notes.ok) fields.notes = notes.error;

  // مالکیت خودرو: خودروی دیگران/غیرفعال ⇒ همان پیام عمومی (افشا نکردن وجود)
  let vehicle: VehicleRecord | null = null;
  if (isUuid(b.vehicleId)) {
    const v = await c.store.getVehicle(b.vehicleId);
    if (v && v.ownerId === user.id && v.status === "active") vehicle = v;
  }
  if (!vehicle) fields.vehicleId = "خودرو را انتخاب کنید";
  const womenOnly = b.womenOnly === true;
  if (womenOnly && profile.gender !== "female") fields.womenOnly = "سفر ویژه‌ی بانوان فقط برای راننده‌ی خانم است (جنسیت را در پروفایل ثبت کنید)";
  const seats = vehicle ? validateSeats(b.seats, vehicle.seatCapacity) : null;
  if (seats && !seats.ok) fields.seats = seats.error;

  if (Object.keys(fields).length > 0 || !origin.ok || !dest.ok || !dep.ok || !fare.ok || !notes.ok || !vehicle || !seats || !seats.ok) {
    return { ok: false, code: "VALIDATION", fields };
  }

  const lim = await c.limiter.hit(`ride:create:${user.id}`, RIDE_POLICY.createsPerDay, 86_400);
  if (!lim.allowed) return { ok: false, code: "RATE_LIMITED" };

  const now = c.now();
  const rec: RideRecord = {
    id: uuidv7(now.getTime()),
    driverId: user.id,
    vehicleId: vehicle.id,
    originLabel: origin.value,
    destLabel: dest.value,
    pickupArea: pickup,
    departureAt: dep.value,
    departureTz: RIDE_TZ,
    seatsTotal: seats.value,
    seatsAvailable: seats.value,
    fareToman: fare.value,
    notes: notes.value,
    pickupDetails: details,
    status: "published",
    cancelReason: null,
    completedAt: null,
    createdAt: now,
    womenOnly,
    isEconomy: b.economy === true,
  };
  const out = await c.store.createRideChecked(rec, { minGapMs: RIDE_POLICY.minGapMinutes * 60_000, maxActive: RIDE_POLICY.maxActivePerDriver, now });
  if (!out.ok) return { ok: false, code: out.code };
  return { ok: true, ride: await toView(c, rec) };
}

export async function listMyRides(c: Container, userId: string): Promise<RideView[]> {
  const rows = await c.store.listRidesByDriver(userId, 50);
  return Promise.all(rows.map((r) => toView(c, r)));
}

/** غیرراننده و ناموجود هر دو null ⇒ 404 (جزئیات عمومی سفر در فاز ۴ می‌آید) */
async function ownedRide(c: Container, userId: string, id: string): Promise<RideRecord | null> {
  if (!isUuid(id)) return null;
  const r = await c.store.getRide(id);
  return r && r.driverId === userId ? r : null;
}

export async function getMyRide(c: Container, userId: string, id: string): Promise<RideView | null> {
  const r = await ownedRide(c, userId, id);
  return r ? toView(c, r) : null;
}

export type MutateRideResult =
  | { ok: true; ride: RideView }
  | { ok: false; code: "NOT_FOUND" | "INVALID_STATE" | "SEATS_LOCKED" }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> };

/** ویرایش محدود: هزینه، توضیحات، محل سوار شدن، ظرفیت (فقط پیش از اولین صندلی گرفته‌شده). مسیر/زمان قابل ویرایش نیست؛ لغو و ثبت دوباره. */
export async function updateRide(c: Container, userId: string, id: string, input: unknown): Promise<MutateRideResult> {
  const r = await ownedRide(c, userId, id);
  if (!r) return { ok: false, code: "NOT_FOUND" };
  if (r.status !== "published" || r.departureAt <= c.now()) return { ok: false, code: "INVALID_STATE" };

  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  const patch: { fareToman?: number; notes?: string | null; pickupArea?: string | null; pickupDetails?: string | null; seatsTotal?: number } = {};
  if (b.fareToman !== undefined) { const x = validateFare(b.fareToman); x.ok ? (patch.fareToman = x.value) : (fields.fareToman = x.error); }
  if (b.notes !== undefined) { const x = validateNotes(b.notes); x.ok ? (patch.notes = x.value) : (fields.notes = x.error); }
  if (b.pickupArea !== undefined) {
    if (b.pickupArea === null || b.pickupArea === "") patch.pickupArea = null;
    else { const x = validatePlaceLabel(b.pickupArea, "محل سوار شدن"); x.ok ? (patch.pickupArea = x.value) : (fields.pickupArea = x.error); }
  }
  if (b.pickupDetails !== undefined) { const x = validateNotes(b.pickupDetails, 200); x.ok ? (patch.pickupDetails = x.value) : (fields.pickupDetails = x.error); }
  if (b.seats !== undefined) {
    const v = await c.store.getVehicle(r.vehicleId);
    const x = validateSeats(b.seats, v?.seatCapacity ?? 0);
    x.ok ? (patch.seatsTotal = x.value) : (fields.seats = x.error);
  }
  if (Object.keys(fields).length > 0 || Object.keys(patch).length === 0) return { ok: false, code: "VALIDATION", fields: Object.keys(fields).length ? fields : { _: "هیچ تغییری ارسال نشده است" } };

  const updated = await c.store.updateRideDetails(r.id, patch);
  if (!updated) return { ok: false, code: patch.seatsTotal !== undefined ? "SEATS_LOCKED" : "INVALID_STATE" };
  return { ok: true, ride: await toView(c, updated) };
}

export async function cancelRide(c: Container, userId: string, id: string, reason: unknown): Promise<MutateRideResult> {
  const r = await ownedRide(c, userId, id);
  if (!r) return { ok: false, code: "NOT_FOUND" };
  if (r.departureAt <= c.now()) return { ok: false, code: "INVALID_STATE" }; // پس از حرکت: «پایان سفر»
  const clean = typeof reason === "string" ? reason.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 200) || null : null;
  const t = await c.store.transitionRide(r.id, ["draft", "published"], { status: "cancelled", cancelReason: clean });
  if (!t) return { ok: false, code: "INVALID_STATE" };
  // گیرندگان باید پیش از cascade (که وضعیت را cancelled می‌کند) مشخص شوند
  const affected = (await c.store.listRequestsForRide(t.id)).filter((q) => q.status === "pending" || q.status === "accepted").map((q) => q.passengerId);
  await c.store.cancelRequestsForRide(t.id, c.now());
  for (const pid of new Set(affected)) await notify(c, pid, "ride_cancelled", { rideId: t.id, route: `${t.originLabel} ← ${t.destLabel}` });
  return { ok: true, ride: await toView(c, t) };
}

export async function completeRide(c: Container, userId: string, id: string): Promise<MutateRideResult> {
  const r = await ownedRide(c, userId, id);
  if (!r) return { ok: false, code: "NOT_FOUND" };
  if (r.departureAt > c.now()) return { ok: false, code: "INVALID_STATE" };
  const t = await c.store.transitionRide(r.id, ["published"], { status: "completed", completedAt: c.now() });
  return t ? { ok: true, ride: await toView(c, t) } : { ok: false, code: "INVALID_STATE" };
}
