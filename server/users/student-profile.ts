import { instantToJalaliLocal } from "../../lib/calendar";
import { isUuid } from "../../lib/validation";
import type { Container } from "../auth/context";
import { getRating, MIN_REVIEWS_FOR_AVERAGE, type RatingView } from "../reviews/service";
import { firstName as firstNameOf } from "../rides/public";

const SCAN = 500;

/**
 * نمایه‌ی عمومی «دانشجو» (نه فقط راننده). فقط برای کاربر واردشده:
 *  - صاحب نمایه، یا
 *  - کسی که راننده است (≥۱ سفر غیرپیش‌نویس) و نمایه‌ی خودِ هدف هم راننده است، یا
 *  - راننده‌ای که از این دانشجو درخواست دریافت کرده.
 * وگرنه null (۴۰۴) تا با حدس شناسه نتوان وجود افراد را فهمید. تاریخچه فقط «تعداد» است، نه مقصد/زمان.
 */
export interface StudentProfile {
  id: string;
  firstName: string;
  university: string | null;
  verified: boolean;
  memberSinceYear: number;
  isSelf: boolean;
  /** سفرهای پایان‌یافته به‌عنوان راننده / مسافر (فقط تعداد) */
  driverTrips: number;
  passengerTrips: number;
  rating: { count: number; avg: number | null };
  reviews: RatingView["recent"];
}

export async function getPublicStudentProfile(c: Container, viewerId: string | null, targetId: string): Promise<StudentProfile | null> {
  if (!viewerId || !isUuid(targetId)) return null;
  const user = await c.store.findUserById(targetId);
  if (!user || user.status !== "active") return null;

  const isSelf = viewerId === targetId;
  const targetRides = await c.store.listRidesByDriver(targetId, SCAN);
  const targetIsDriver = targetRides.some((r) => r.status !== "draft");

  let allowed = isSelf || targetIsDriver;
  if (!allowed) {
    // راننده‌ای که از این دانشجو درخواست دریافت کرده
    const mine = await c.store.listRidesByDriver(viewerId, SCAN);
    for (const r of mine) {
      if (r.status === "draft") continue;
      if ((await c.store.listRequestsForRide(r.id)).some((q) => q.passengerId === targetId)) {
        allowed = true;
        break;
      }
    }
  }
  if (!allowed) return null;

  const [profile, rating, reqs] = await Promise.all([c.store.getProfile(targetId), getRating(c, targetId, true), c.store.listRequestsByPassenger(targetId, SCAN)]);
  const uni = profile ? await c.store.getUniversity(profile.universityId) : null;
  let passengerTrips = 0;
  for (const q of reqs) {
    if (q.status !== "accepted") continue;
    if ((await c.store.getRide(q.rideId))?.status === "completed") passengerTrips++;
  }
  return {
    id: user.id,
    firstName: firstNameOf(user.displayName),
    university: uni?.nameFa ?? null,
    verified: profile?.verificationState === "approved",
    memberSinceYear: instantToJalaliLocal(user.createdAt).jy,
    isSelf,
    driverTrips: targetRides.filter((r) => r.status === "completed").length,
    passengerTrips,
    rating: { count: rating.count, avg: rating.avg },
    reviews: rating.count >= MIN_REVIEWS_FOR_AVERAGE ? rating.recent : [],
  };
}
