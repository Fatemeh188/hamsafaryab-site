import { instantToZonedParts } from "../../lib/calendar";
import { SEAT_LABELS, offeredSeats, splitSeats } from "../../lib/rides/seats";
import { matchesScope, rideScope, type RideScope } from "../../lib/geo/cities";
import { isUuid } from "../../lib/validation";
import { parseSearchParams } from "../../lib/validation/search";
import type { Container } from "../auth/context";
import type { RideRecord, UserRecord, VehicleRecord } from "../auth/ports";

export const firstName = (displayName: string | null): string => (displayName?.trim().split(/\s+/)[0] ?? "") || "کاربر";

const vehiclePublic = (v: VehicleRecord | null) => (v ? { makeModel: v.makeModel, color: v.color, category: v.category, plateLast2: v.plateLast2 } : null);

/** کارت نتیجه‌ی جستجو — عمومی: بدون یادداشت، بدون جزئیات محل، فقط نام کوچک راننده */
export interface RideCard {
  id: string;
  originLabel: string;
  destLabel: string;
  pickupArea: string | null;
  departureAt: string;
  seatsAvailable: number;
  seatsTotal: number;
  fareToman: number;
  driverFirstName: string;
  scope: RideScope;
  /** ویژه‌ی بانوان / علامت «اقتصادی» راننده */
  womenOnly: boolean;
  economy: boolean;
  vehicle: { makeModel: string; color: string; category: VehicleRecord["category"]; plateLast2: string } | null;
}

export function cardOf(ride: RideRecord, vehicle: VehicleRecord | null, driverName: string | null): RideCard {
  return {
    id: ride.id,
    originLabel: ride.originLabel,
    destLabel: ride.destLabel,
    pickupArea: ride.pickupArea,
    departureAt: ride.departureAt.toISOString(),
    seatsAvailable: ride.seatsAvailable,
    seatsTotal: ride.seatsTotal,
    fareToman: ride.fareToman,
    driverFirstName: firstName(driverName),
    scope: rideScope(ride.originLabel, ride.destLabel),
    womenOnly: ride.womenOnly === true,
    economy: ride.isEconomy === true,
    vehicle: vehiclePublic(vehicle),
  };
}

export interface ScopeCounts {
  all: number;
  city: number;
  intercity: number;
}

export type SearchResult =
  | { ok: true; rides: RideCard[]; total: number; page: number; pageSize: number; scope: "all" | "city" | "intercity"; counts: ScopeCounts }
  | { ok: false; fields: Record<string, string> };

/** سقف تعداد سفرِ واکشی‌شده برای شمارش و فیلتر نوع سفر (نوع سفر از متن تشخیص داده می‌شود، نه ستون پایگاه‌داده) */
export const SEARCH_SCOPE_FETCH_CAP = 500;

export async function searchPublicRides(c: Container, sp: URLSearchParams): Promise<SearchResult> {
  const parsed = parseSearchParams(sp);
  if (!parsed.ok) return parsed;
  const q = parsed.value;
  const { rows } = await c.store.searchRides(
    { origin: q.origin, dest: q.dest, from: q.from, to: q.to, minFare: q.minFare, maxFare: q.maxFare, minSeats: q.minSeats, category: q.category, sort: q.sort },
    c.now(),
    0,
    SEARCH_SCOPE_FETCH_CAP,
  );
  const inTimeRange = (iso: string): boolean => {
    if (q.timeFrom === undefined && q.timeTo === undefined) return true;
    const p = instantToZonedParts(new Date(iso));
    const m = p.hour * 60 + p.minute;
    return (q.timeFrom === undefined || m >= q.timeFrom) && (q.timeTo === undefined || m <= q.timeTo);
  };
  const cards = rows.map(({ ride, vehicle, driverName }) => cardOf(ride, vehicle, driverName)).filter((r) => inTimeRange(r.departureAt))
    .filter((r) => (q.womenOnly ? r.womenOnly : true) && (q.economyOnly ? r.economy : true));
  const counts: ScopeCounts = {
    all: cards.length,
    city: cards.filter((r) => matchesScope(r.scope, "city")).length,
    intercity: cards.filter((r) => matchesScope(r.scope, "intercity")).length,
  };
  const filtered = cards.filter((r) => matchesScope(r.scope, q.scope));
  const start = (q.page - 1) * q.limit;
  return { ok: true, total: filtered.length, page: q.page, pageSize: q.limit, scope: q.scope, counts, rides: filtered.slice(start, start + q.limit) };
}

export interface RideDetail {
  id: string;
  status: RideRecord["status"];
  originLabel: string;
  destLabel: string;
  pickupArea: string | null;
  /** فقط راننده و مسافران تأییدشده (D-06) */
  pickupDetails: string | null;
  departureAt: string;
  seatsAvailable: number;
  seatsTotal: number;
  fareToman: number;
  notes: string | null;
  cancelReason: string | null;
  womenOnly: boolean;
  economy: boolean;
  /** نقشه‌ی صندلی‌های عرضه‌شده؛ taken = برای مسافر دیگری تأیید شده */
  seatMap: Array<{ id: string; label: string; taken: boolean }>;
  driver: { id: string; firstName: string; university: string | null; verified: boolean; rating: { count: number; avg: number | null } };
  vehicle: ReturnType<typeof vehiclePublic>;
  viewer: {
    isOwner: boolean;
    saved: boolean;
    isParticipant: boolean;
    request: { id: string; status: string; seats: number } | null;
    /** کد دلیل عدم امکان درخواست (برای UI)؛ null = می‌تواند درخواست بدهد */
    cannotRequest: "GUEST" | "OWNER" | "NOT_VERIFIED" | "WOMEN_ONLY" | "FULL" | "CLOSED" | "HAS_REQUEST" | null;
  };
}

/**
 * جزئیات سفر. منتشرشده‌ی آینده = عمومی (مهمان هم می‌بیند)؛ سفر لغو/پایان‌یافته/گذشته فقط برای راننده
 * و کسانی که درخواست/مشارکت دارند. بقیه ۴۰۴ (افشا نکردن وجود).
 */
export async function getRideDetail(c: Container, rideId: string, viewer: UserRecord | null): Promise<RideDetail | null> {
  if (!isUuid(rideId)) return null;
  const ride = await c.store.getRide(rideId);
  if (!ride) return null;
  const now = c.now();
  const isOwner = viewer?.id === ride.driverId;
  const myReq = viewer ? await c.store.getActiveRequest(ride.id, viewer.id) : null;
  const part = viewer ? await c.store.getParticipant(ride.id, viewer.id) : null;
  const involved = isOwner || !!myReq || part?.status === "confirmed";
  const open = ride.status === "published" && ride.departureAt > now;
  const driver = await c.store.findUserById(ride.driverId);
  if (!involved && (!open || driver?.status !== "active")) return null;

  const [vehicle, dProfile] = await Promise.all([c.store.getVehicle(ride.vehicleId), c.store.getProfile(ride.driverId)]);
  const uni = dProfile ? await c.store.getUniversity(dProfile.universityId) : null;
  const isParticipant = part?.status === "confirmed";

  let cannot: RideDetail["viewer"]["cannotRequest"] = null;
  if (!viewer) cannot = "GUEST";
  else if (isOwner) cannot = "OWNER";
  else if (!open) cannot = "CLOSED";
  else if (myReq) cannot = "HAS_REQUEST";
  else if (ride.seatsAvailable < 1) cannot = "FULL";
  else {
    const prof = await c.store.getProfile(viewer.id);
    if (!prof || prof.verificationState !== "approved") cannot = "NOT_VERIFIED";
    else if (ride.womenOnly && prof.gender !== "female") cannot = "WOMEN_ONLY";
  }
  const taken = new Set((await c.store.listRequestsForRide(ride.id)).filter((r) => r.status === "accepted").flatMap((r) => splitSeats(r.seatChoices)));

  return {
    id: ride.id,
    status: ride.status,
    originLabel: ride.originLabel,
    destLabel: ride.destLabel,
    pickupArea: ride.pickupArea,
    pickupDetails: isOwner || isParticipant ? ride.pickupDetails : null,
    departureAt: ride.departureAt.toISOString(),
    seatsAvailable: ride.seatsAvailable,
    seatsTotal: ride.seatsTotal,
    fareToman: ride.fareToman,
    notes: ride.notes,
    cancelReason: ride.status === "cancelled" ? ride.cancelReason : null,
    womenOnly: ride.womenOnly === true,
    economy: ride.isEconomy === true,
    seatMap: offeredSeats(ride.seatsTotal).map((id) => ({ id, label: SEAT_LABELS[id], taken: taken.has(id) })),
    driver: { id: ride.driverId, firstName: firstName(driver?.displayName ?? null), university: uni?.nameFa ?? null, verified: dProfile?.verificationState === "approved", rating: await c.store.ratingSummary(ride.driverId).then((x) => ({ count: x.count, avg: x.count >= 3 && x.avg !== null ? Math.round(x.avg * 10) / 10 : null })) },
    vehicle: vehiclePublic(vehicle),
    viewer: {
      isOwner,
      saved: viewer ? await c.store.isRideSaved(viewer.id, ride.id) : false,
      isParticipant: !!isParticipant,
      request: myReq ? { id: myReq.id, status: myReq.status, seats: myReq.seats } : null,
      cannotRequest: cannot,
    },
  };
}

/** ذخیره/حذف از ذخیره‌ها — فقط برای سفر عمومی/باز */
export async function setSaved(c: Container, user: UserRecord, rideId: string, saved: boolean): Promise<"ok" | "NOT_FOUND" | "RATE_LIMITED"> {
  if (!isUuid(rideId)) return "NOT_FOUND";
  const ride = await c.store.getRide(rideId);
  if (!ride || (saved && (ride.status !== "published" || ride.departureAt <= c.now() || ride.driverId === user.id))) return saved ? "NOT_FOUND" : "ok";
  const lim = await c.limiter.hit(`ride:save:${user.id}`, 120, 3600);
  if (!lim.allowed) return "RATE_LIMITED";
  if (saved) await c.store.saveRide(user.id, rideId, c.now());
  else await c.store.unsaveRide(user.id, rideId);
  return "ok";
}
