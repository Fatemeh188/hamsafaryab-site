import { uuidv7 } from "../lib/uuid7";
import { isUuid } from "../../lib/validation";
import { parseIntLike, validateNotes } from "../../lib/validation/rides";
import type { Container } from "../auth/context";
import type { RideRecord, RideRequestRecord, UserRecord } from "../auth/ports";
import { firstName } from "../rides/public";
import { notify } from "../notifications/service";
import { joinSeats, parseSeatChoices, splitSeats } from "../../lib/rides/seats";

const routeLabel = (r: { originLabel: string; destLabel: string }) => `${r.originLabel} ← ${r.destLabel}`;

export const REQUEST_POLICY = {
  maxSeatsPerRequest: 4,
  ttlHours: 48,
  maxPending: 5,
  createsPerDay: 20,
  lateCancelHours: 2,
  maxReasonLength: 120,
} as const;

export interface RequestView {
  id: string;
  rideId: string;
  seats: number;
  status: RideRequestRecord["status"];
  message: string | null;
  createdAt: string;
  decidedAt: string | null;
  expiresAt: string;
  seatChoices: string[];
}

const view = (r: RideRequestRecord, now: Date): RequestView => ({
  id: r.id,
  rideId: r.rideId,
  seats: r.seats,
  // درخواست pending منقضی‌شده پیش از اجرای کرون هم «منقضی» نمایش داده می‌شود
  status: r.status === "pending" && r.expiresAt <= now ? "expired" : r.status,
  message: r.message,
  createdAt: r.createdAt.toISOString(),
  decidedAt: r.decidedAt?.toISOString() ?? null,
  expiresAt: r.expiresAt.toISOString(),
  seatChoices: splitSeats(r.seatChoices),
});

export type CreateRequestResult =
  | { ok: true; request: RequestView }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> }
  | { ok: false; code: "NOT_FOUND" | "NOT_VERIFIED" | "ACCOUNT_INACTIVE" | "OWN_RIDE" | "RIDE_FULL" | "WOMEN_ONLY" | "SEAT_TAKEN" | "DUPLICATE" | "DECLINED" | "TOO_MANY_PENDING" | "RATE_LIMITED" };

export async function createRequest(c: Container, user: UserRecord, rideId: string, input: unknown): Promise<CreateRequestResult> {
  if (user.status !== "active") return { ok: false, code: "ACCOUNT_INACTIVE" };
  const prof = await c.store.getProfile(user.id);
  if (!prof || prof.verificationState !== "approved") return { ok: false, code: "NOT_VERIFIED" };
  if (!isUuid(rideId)) return { ok: false, code: "NOT_FOUND" };
  const now = c.now();
  const ride = await c.store.getRide(rideId);
  const driver = ride ? await c.store.findUserById(ride.driverId) : null;
  if (!ride || ride.status !== "published" || ride.departureAt <= now || driver?.status !== "active") return { ok: false, code: "NOT_FOUND" };
  if (ride.driverId === user.id) return { ok: false, code: "OWN_RIDE" };
  if (ride.womenOnly && prof.gender !== "female") return { ok: false, code: "WOMEN_ONLY" };

  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  const seats = b.seats === undefined ? 1 : parseIntLike(b.seats);
  if (seats === null || seats < 1 || seats > REQUEST_POLICY.maxSeatsPerRequest) fields.seats = `تعداد صندلی باید بین ۱ تا ${REQUEST_POLICY.maxSeatsPerRequest} باشد`;
  const msg = validateNotes(b.message, 300);
  if (!msg.ok) fields.message = msg.error;
  const choice = seats === null ? null : parseSeatChoices(b.seatChoices, seats, ride.seatsTotal);
  if (choice && !choice.ok) fields.seatChoices = "صندلی انتخاب‌شده نامعتبر است";
  if (Object.keys(fields).length > 0 || seats === null || !msg.ok || !choice || !choice.ok) return { ok: false, code: "VALIDATION", fields };
  if (choice.seats.length > 0 && (await takenSeats(c, ride.id)).some((s) => (choice.seats as readonly string[]).includes(s))) return { ok: false, code: "SEAT_TAKEN" };
  if (ride.seatsAvailable < seats) return { ok: false, code: "RIDE_FULL" };

  const lim = await c.limiter.hit(`request:create:${user.id}`, REQUEST_POLICY.createsPerDay, 86_400);
  if (!lim.allowed) return { ok: false, code: "RATE_LIMITED" };

  const rec: RideRequestRecord = {
    id: uuidv7(now.getTime()),
    rideId: ride.id,
    passengerId: user.id,
    seats,
    status: "pending",
    message: msg.value,
    lateCancel: false,
    seatChoices: joinSeats(choice.seats),
    decidedAt: null,
    expiresAt: new Date(Math.min(now.getTime() + REQUEST_POLICY.ttlHours * 3_600_000, ride.departureAt.getTime())),
    createdAt: now,
  };
  // راننده پیش‌تر این مسافر را رد/برداشته؛ تصمیم راننده با درخواست دوباره دور زده نمی‌شود
  if ((await c.store.listRequestsForRide(ride.id)).some((x) => x.passengerId === user.id && x.status === "rejected")) return { ok: false, code: "DECLINED" };
  const out = await c.store.createRequest(rec, { maxPending: REQUEST_POLICY.maxPending, now });
  if (!out.ok) return { ok: false, code: out.code };
  await notify(c, ride.driverId, "request_received", { rideId: ride.id, requestId: rec.id, route: routeLabel(ride), name: firstName(user.displayName) });
  return { ok: true, request: view(rec, now) };
}

export interface MyRequestItem extends RequestView {
  ride: { originLabel: string; destLabel: string; departureAt: string; fareToman: number; status: RideRecord["status"] } | null;
}

export async function listMyRequests(c: Container, userId: string): Promise<MyRequestItem[]> {
  const now = c.now();
  const rows = await c.store.listRequestsByPassenger(userId, 50);
  return Promise.all(
    rows.map(async (r) => {
      const ride = await c.store.getRide(r.rideId);
      return { ...view(r, now), ride: ride ? { originLabel: ride.originLabel, destLabel: ride.destLabel, departureAt: ride.departureAt.toISOString(), fareToman: ride.fareToman, status: ride.status } : null };
    }),
  );
}

/** نمای راننده از مسافر: نام کوچک، دانشگاه، رشته — هرگز موبایل یا شماره دانشجویی */
export interface DriverRequestItem extends RequestView {
  passenger: { id: string; firstName: string; university: string | null; fieldOfStudy: string | null };
}

export async function listRequestsForDriver(c: Container, driverId: string, rideId: string): Promise<DriverRequestItem[] | null> {
  if (!isUuid(rideId)) return null;
  const ride = await c.store.getRide(rideId);
  if (!ride || ride.driverId !== driverId) return null;
  const now = c.now();
  const rows = await c.store.listRequestsForRide(ride.id);
  return Promise.all(
    rows.map(async (r) => {
      const [u, p] = await Promise.all([c.store.findUserById(r.passengerId), c.store.getProfile(r.passengerId)]);
      const uni = p ? await c.store.getUniversity(p.universityId) : null;
      return { ...view(r, now), passenger: { id: r.passengerId, firstName: firstName(u?.displayName ?? null), university: uni?.nameFa ?? null, fieldOfStudy: p?.fieldOfStudy ?? null } };
    }),
  );
}

export type DecideResult = { ok: true; request: RequestView } | { ok: false; code: "NOT_FOUND" | "INVALID_STATE" | "RIDE_FULL" } | { ok: false; code: "VALIDATION"; fields: Record<string, string> };

/** تصمیم راننده. غیرراننده ⇒ NOT_FOUND (IDOR). تأیید اتمیک در Store (قفل + کسر شرطی ظرفیت). */
export async function decideRequest(c: Container, driver: UserRecord, requestId: string, decision: "accept" | "reject", reasonInput?: unknown): Promise<DecideResult> {
  if (!isUuid(requestId)) return { ok: false, code: "NOT_FOUND" };
  const q = await c.store.getRequest(requestId);
  const ride = q ? await c.store.getRide(q.rideId) : null;
  if (!q || !ride || ride.driverId !== driver.id) return { ok: false, code: "NOT_FOUND" };
  const now = c.now();
  if (decision === "reject") {
    // دلیل اختیاری (همان قواعد متن: بدون شماره/لینک/آیدی)؛ به مسافر نشان داده می‌شود
    const reason = validateNotes(reasonInput, REQUEST_POLICY.maxReasonLength);
    if (!reason.ok) return { ok: false, code: "VALIDATION", fields: { reason: reason.error } };
    if (q.status === "accepted") {
      // برداشتن مسافر تأییدشده: فقط پیش از حرکت و فقط روی سفر باز
      if (ride.status !== "published" || ride.departureAt <= now) return { ok: false, code: "INVALID_STATE" };
      const r = await c.store.removeAccepted(q.id, now);
      if (!r) return { ok: false, code: "INVALID_STATE" };
      await notify(c, q.passengerId, "request_removed", { rideId: ride.id, route: routeLabel(ride), ...(reason.value ? { reason: reason.value } : {}) });
      return { ok: true, request: view(r, now) };
    }
    const r = await c.store.decidePending(q.id, "rejected", now);
    if (!r) return { ok: false, code: "INVALID_STATE" };
    await notify(c, q.passengerId, "request_rejected", { rideId: ride.id, route: routeLabel(ride), ...(reason.value ? { reason: reason.value } : {}) });
    return { ok: true, request: view(r, now) };
  }
  // صندلی انتخابی مسافر نباید با مسافر تأییدشده‌ی دیگری یکی باشد
  const wanted = splitSeats(q.seatChoices);
  if (wanted.length > 0 && (await takenSeats(c, ride.id, q.id)).some((s) => (wanted as readonly string[]).includes(s))) return { ok: false, code: "INVALID_STATE" };
  const out = await c.store.acceptRequest(q.id, now);
  if (out.ok) {
    await notify(c, q.passengerId, "request_accepted", { rideId: ride.id, route: routeLabel(ride) });
    return { ok: true, request: view(out.request, now) };
  }
  if (out.code === "RIDE_FULL") return { ok: false, code: "RIDE_FULL" };
  if (out.code === "NOT_FOUND") return { ok: false, code: "NOT_FOUND" };
  return { ok: false, code: "INVALID_STATE" };
}

/** انصراف مسافر: pending همیشه؛ accepted فقط پیش از حرکت (انصراف دیرهنگام <۲ ساعت فقط علامت می‌خورد). */
export async function withdrawRequest(c: Container, user: UserRecord, requestId: string): Promise<DecideResult> {
  if (!isUuid(requestId)) return { ok: false, code: "NOT_FOUND" };
  const q = await c.store.getRequest(requestId);
  if (!q || q.passengerId !== user.id) return { ok: false, code: "NOT_FOUND" };
  const now = c.now();
  if (q.status === "pending") {
    const r = await c.store.decidePending(q.id, "withdrawn", now);
    if (!r) return { ok: false, code: "INVALID_STATE" };
    await notifyWithdrawn(c, user, q.rideId);
    return { ok: true, request: view(r, now) };
  }
  if (q.status === "accepted") {
    const ride = await c.store.getRide(q.rideId);
    if (!ride || ride.status !== "published" || ride.departureAt <= now) return { ok: false, code: "INVALID_STATE" };
    const late = ride.departureAt.getTime() - now.getTime() < REQUEST_POLICY.lateCancelHours * 3_600_000;
    const r = await c.store.withdrawAccepted(q.id, user.id, late, now);
    if (!r) return { ok: false, code: "INVALID_STATE" };
    await notifyWithdrawn(c, user, q.rideId);
    return { ok: true, request: view(r, now) };
  }
  return { ok: false, code: "INVALID_STATE" };
}

async function notifyWithdrawn(c: Container, passenger: UserRecord, rideId: string): Promise<void> {
  const ride = await c.store.getRide(rideId);
  if (ride) await notify(c, ride.driverId, "request_withdrawn", { rideId, route: routeLabel(ride), name: firstName(passenger.displayName) });
}

/** صندلی‌های اشغال‌شده: صندلی‌های انتخابی درخواست‌های «تأییدشده» (به‌جز درخواست جاری) */
export async function takenSeats(c: Container, rideId: string, exceptRequestId?: string): Promise<string[]> {
  const rows = await c.store.listRequestsForRide(rideId);
  return rows.filter((r) => r.status === "accepted" && r.id !== exceptRequestId).flatMap((r) => splitSeats(r.seatChoices));
}
