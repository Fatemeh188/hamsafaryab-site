import type { Container } from "../auth/context";
import type { RideRecord, RideRequestRecord } from "../auth/ports";
import { listMyNotifications, type NotificationView } from "../notifications/service";
import { cardOf, firstName, type RideCard } from "../rides/public";
import { listMyRides, type RideView } from "../rides/service";

export interface DashboardView {
  stats: { upcomingAsDriver: number; completedAsDriver: number; pendingReceived: number; myPending: number; upcomingAsPassenger: number; saved: number };
  driverRides: RideView[];
  receivedRequests: Array<{ id: string; rideId: string; route: string; passengerFirstName: string; seats: number; createdAt: string }>;
  trips: Array<{ requestId: string; ride: RideCard }>;
  myRequests: Array<{ id: string; rideId: string; route: string; status: string; seats: number }>;
  saved: RideCard[];
  notifications: { unread: number; items: NotificationView[] };
}

const effectiveStatus = (q: RideRequestRecord, now: Date) => (q.status === "pending" && q.expiresAt <= now ? "expired" : q.status);
const isOpen = (r: RideRecord | null, now: Date): r is RideRecord => !!r && r.status === "published" && r.departureAt > now;

/** فقط داده‌ی خود کاربر جاری. هر کوئری با شناسه‌ی کاربر محدود می‌شود (نه فیلتر پس از خواندن همه). */
export async function getDashboard(c: Container, userId: string): Promise<DashboardView> {
  const now = c.now();
  const [myRides, pendingReceived, myReqs, savedIds, notif] = await Promise.all([
    listMyRides(c, userId),
    c.store.listPendingRequestsForDriver(userId, now, 20),
    c.store.listRequestsByPassenger(userId, 50),
    c.store.listSavedRideIds(userId, 50),
    listMyNotifications(c, userId, 5),
  ]);

  const rideCache = new Map<string, RideRecord | null>();
  const rideOf = async (id: string) => {
    if (!rideCache.has(id)) rideCache.set(id, await c.store.getRide(id));
    return rideCache.get(id) ?? null;
  };
  const cardFor = async (r: RideRecord): Promise<RideCard> => cardOf(r, await c.store.getVehicle(r.vehicleId), (await c.store.findUserById(r.driverId))?.displayName ?? null);

  const upcomingDriver = myRides.filter((r) => r.status === "published" && new Date(r.departureAt) > now);

  const received = await Promise.all(
    pendingReceived.slice(0, 5).map(async (q) => {
      const [ride, u] = await Promise.all([rideOf(q.rideId), c.store.findUserById(q.passengerId)]);
      return { id: q.id, rideId: q.rideId, route: ride ? `${ride.originLabel} ← ${ride.destLabel}` : "", passengerFirstName: firstName(u?.displayName ?? null), seats: q.seats, createdAt: q.createdAt.toISOString() };
    }),
  );

  const accepted = myReqs.filter((q) => q.status === "accepted");
  const trips: DashboardView["trips"] = [];
  for (const q of accepted) {
    const ride = await rideOf(q.rideId);
    if (isOpen(ride, now)) trips.push({ requestId: q.id, ride: await cardFor(ride) });
  }
  trips.sort((a, b) => a.ride.departureAt.localeCompare(b.ride.departureAt));

  const mine = await Promise.all(
    myReqs.slice(0, 5).map(async (q) => {
      const ride = await rideOf(q.rideId);
      return { id: q.id, rideId: q.rideId, route: ride ? `${ride.originLabel} ← ${ride.destLabel}` : "", status: effectiveStatus(q, now), seats: q.seats };
    }),
  );

  const saved: RideCard[] = [];
  for (const id of savedIds) {
    const ride = await rideOf(id);
    const driver = ride ? await c.store.findUserById(ride.driverId) : null;
    if (isOpen(ride, now) && driver?.status === "active") saved.push(await cardFor(ride));
    if (saved.length >= 5) break;
  }

  return {
    stats: {
      upcomingAsDriver: upcomingDriver.length,
      completedAsDriver: myRides.filter((r) => r.status === "completed").length,
      pendingReceived: pendingReceived.length,
      myPending: myReqs.filter((q) => effectiveStatus(q, now) === "pending").length,
      upcomingAsPassenger: trips.length,
      saved: savedIds.length,
    },
    driverRides: upcomingDriver.slice(0, 5),
    receivedRequests: received,
    trips: trips.slice(0, 5),
    myRequests: mine,
    saved,
    notifications: { unread: notif.unread, items: notif.notifications },
  };
}

export interface HistoryView {
  drove: RideView[];
  rode: Array<{ requestId: string; ride: RideCard; departureAt: string }>;
}

/** تاریخچه: سفرهای پایان‌یافته/لغوشده‌ی خودم به‌عنوان راننده و سفرهای انجام‌شده به‌عنوان مسافر */
export async function getHistory(c: Container, userId: string): Promise<HistoryView> {
  const now = c.now();
  const mine = await listMyRides(c, userId);
  const drove = mine.filter((r) => r.status === "completed" || r.status === "cancelled" || (r.status === "published" && new Date(r.departureAt) <= now)).slice(0, 20);
  const reqs = await c.store.listRequestsByPassenger(userId, 100);
  const rode: HistoryView["rode"] = [];
  for (const q of reqs) {
    if (q.status !== "accepted") continue;
    const ride = await c.store.getRide(q.rideId);
    if (ride && (ride.status === "completed" || (ride.status === "published" && ride.departureAt <= now))) {
      const driver = await c.store.findUserById(ride.driverId);
      rode.push({ requestId: q.id, ride: cardOf(ride, await c.store.getVehicle(ride.vehicleId), driver?.displayName ?? null), departureAt: ride.departureAt.toISOString() });
    }
    if (rode.length >= 20) break;
  }
  return { drove, rode };
}
