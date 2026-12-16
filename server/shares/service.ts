import { SHARE_POLICY, SHARE_TOKEN_RE } from "../../lib/share";
import { isUuid } from "../../lib/validation";
import type { Container } from "../auth/context";
import type { UserRecord, VehicleRecord } from "../auth/ports";
import { randomToken, sha256Hex } from "../crypto";
import { uuidv7 } from "../lib/uuid7";
import { firstName } from "../rides/public";

const HOUR = 3_600_000;

export type CreateShareResult =
  | { ok: true; token: string; path: string; expiresAt: string; active: number }
  | { ok: false; code: "NOT_FOUND" | "ACCOUNT_INACTIVE" | "TOO_MANY" | "RATE_LIMITED" };

/**
 * ساخت لینک اشتراک برای نزدیکان. فقط راننده یا مسافر تأییدشده‌ی یک سفر «منتشرشده»؛ وگرنه ۴۰۴.
 * توکن ۲۵۶ بیتی تصادفی است و فقط هش آن ذخیره می‌شود (نمی‌توان بعداً دوباره نشانش داد).
 * اعتبار تا ۲۴ ساعت پس از زمان حرکت.
 */
export async function createShare(c: Container, user: UserRecord, rideId: string): Promise<CreateShareResult> {
  if (user.status !== "active") return { ok: false, code: "ACCOUNT_INACTIVE" };
  if (!isUuid(rideId)) return { ok: false, code: "NOT_FOUND" };
  const ride = await c.store.getRide(rideId);
  if (!ride || ride.status !== "published") return { ok: false, code: "NOT_FOUND" };
  const now = c.now();
  const expiresAt = new Date(ride.departureAt.getTime() + SHARE_POLICY.expiresAfterDepartureHours * HOUR);
  if (now >= expiresAt) return { ok: false, code: "NOT_FOUND" };
  const part = ride.driverId === user.id ? null : await c.store.getParticipant(rideId, user.id);
  if (ride.driverId !== user.id && part?.status !== "confirmed") return { ok: false, code: "NOT_FOUND" };

  if (!(await c.limiter.hit(`share:create:${user.id}`, SHARE_POLICY.createsPerDay, 86_400)).allowed) return { ok: false, code: "RATE_LIMITED" };
  const token = randomToken(32);
  const ok = await c.store.createShareLimited({ id: uuidv7(now.getTime()), rideId, userId: user.id, tokenHash: sha256Hex(token), createdAt: now, expiresAt, revokedAt: null }, SHARE_POLICY.maxActivePerRide, now);
  if (!ok) return { ok: false, code: "TOO_MANY" };
  return { ok: true, token, path: `/s/${token}`, expiresAt: expiresAt.toISOString(), active: await c.store.countActiveShares(rideId, user.id, now) };
}

/** توقف اشتراک: همه‌ی لینک‌های فعال خودِ کاربر برای این سفر. idempotent؛ شرط شرکت‌کننده‌بودن ندارد (کسی که از سفر خارج شده هم باید بتواند لینکش را ببندد). */
export async function revokeMyShares(c: Container, user: UserRecord, rideId: string): Promise<{ revoked: number }> {
  if (!isUuid(rideId)) return { revoked: 0 };
  return { revoked: await c.store.revokeShares(rideId, user.id, c.now()) };
}

export async function countMyActiveShares(c: Container, user: UserRecord, rideId: string): Promise<number> {
  return isUuid(rideId) ? c.store.countActiveShares(rideId, user.id, c.now()) : 0;
}

export type SharedPhase = "upcoming" | "departed" | "completed" | "cancelled";

/**
 * نمای عمومی لینک اشتراک — هر کسی با لینک می‌بیند، پس فقط داده‌ی کم‌خطر:
 * مسیر، زمان، وضعیت، نام کوچک راننده و اشتراک‌گذار، مشخصات خودرو با دو رقم کد پلاک.
 * هرگز: شماره‌ها، نام کامل، سایر مسافران، یادداشت، محل دقیق سوار شدن، هزینه، پلاک کامل.
 */
export interface SharedRideView {
  originLabel: string;
  destLabel: string;
  pickupArea: string | null;
  departureAt: string;
  phase: SharedPhase;
  sharedBy: { firstName: string; role: "driver" | "passenger" };
  driverFirstName: string;
  vehicle: { makeModel: string; color: string; category: VehicleRecord["category"]; plateLast2: string } | null;
  expiresAt: string;
}

/**
 * هر دلیلی برای نامعتبری (قالب غلط، ناموجود، لغو‌شده، منقضی، اشتراک‌گذار دیگر در سفر نیست یا حسابش فعال نیست)
 * یک نتیجه‌ی یکسان `null` می‌دهد تا از روی پاسخ نتوان حدس زد.
 */
export async function getSharedRide(c: Container, token: string): Promise<SharedRideView | null> {
  if (typeof token !== "string" || !SHARE_TOKEN_RE.test(token)) return null;
  const rec = await c.store.findShareByTokenHash(sha256Hex(token));
  const now = c.now();
  if (!rec || rec.revokedAt || rec.expiresAt <= now) return null;
  const ride = await c.store.getRide(rec.rideId);
  if (!ride) return null;
  const sharer = await c.store.findUserById(rec.userId);
  if (!sharer || sharer.status !== "active") return null;
  const isDriver = ride.driverId === sharer.id;
  if (!isDriver && (await c.store.getParticipant(ride.id, sharer.id))?.status !== "confirmed") return null;
  if (ride.status === "draft") return null;

  const [driver, vehicle] = await Promise.all([isDriver ? Promise.resolve(sharer) : c.store.findUserById(ride.driverId), c.store.getVehicle(ride.vehicleId)]);
  const phase: SharedPhase = ride.status === "cancelled" ? "cancelled" : ride.status === "completed" ? "completed" : now < ride.departureAt ? "upcoming" : "departed";
  return {
    originLabel: ride.originLabel,
    destLabel: ride.destLabel,
    pickupArea: ride.pickupArea,
    departureAt: ride.departureAt.toISOString(),
    phase,
    sharedBy: { firstName: firstName(sharer.displayName), role: isDriver ? "driver" : "passenger" },
    driverFirstName: firstName(driver?.displayName ?? null),
    vehicle: vehicle ? { makeModel: vehicle.makeModel, color: vehicle.color, category: vehicle.category, plateLast2: vehicle.plateLast2 } : null,
    expiresAt: rec.expiresAt.toISOString(),
  };
}
