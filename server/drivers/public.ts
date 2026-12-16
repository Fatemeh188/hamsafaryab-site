import { instantToJalaliLocal } from "../../lib/calendar";
import { isUuid } from "../../lib/validation";
import type { Container } from "../auth/context";
import { getRating, MIN_REVIEWS_FOR_AVERAGE, type RatingView } from "../reviews/service";
import { cardOf, firstName as firstNameOf, type RideCard } from "../rides/public";

export const DRIVER_PROFILE_POLICY = { scanLimit: 500, upcomingLimit: 5 } as const;

/**
 * نمایه‌ی عمومی راننده — مهمان هم می‌بیند، پس فقط داده‌ی عمومی:
 * نام کوچک، دانشگاه، نشان تأیید، سال عضویت، تعداد سفر پایان‌یافته، امتیاز و سفرهای آینده.
 * هرگز: شماره، نام کامل، شماره‌ی دانشجویی، پلاک کامل، محل دقیق سوار شدن، یادداشت سفر.
 */
export interface PublicDriverProfile {
  id: string;
  firstName: string;
  university: string | null;
  verified: boolean;
  /** سال جلالی ثبت‌نام */
  memberSinceYear: number;
  completedRides: number;
  rating: { count: number; avg: number | null };
  /** نظرهای تکی فقط از ≥۳ نظر به بالا (هم‌قاعده با میانگین) تا با یک نظر، نظردهنده قابل‌حدس نباشد */
  reviews: RatingView["recent"];
  upcoming: RideCard[];
}

/**
 * فقط کاربر فعالی که دست‌کم یک سفر غیرپیش‌نویس ثبت کرده «راننده» حساب می‌شود؛ وگرنه ۴۰۴
 * (تا با حدس شناسه نتوان وجود مسافرهای معمولی را فهمید).
 */
export async function getPublicDriverProfile(c: Container, userId: string): Promise<PublicDriverProfile | null> {
  if (!isUuid(userId)) return null;
  const user = await c.store.findUserById(userId);
  if (!user || user.status !== "active") return null;
  const rides = await c.store.listRidesByDriver(userId, DRIVER_PROFILE_POLICY.scanLimit);
  if (!rides.some((r) => r.status !== "draft")) return null;

  const now = c.now();
  const [profile, rating] = await Promise.all([c.store.getProfile(userId), getRating(c, userId, true)]);
  const uni = profile ? await c.store.getUniversity(profile.universityId) : null;

  const open = rides
    .filter((r) => r.status === "published" && r.departureAt > now)
    .sort((a, b) => a.departureAt.getTime() - b.departureAt.getTime())
    .slice(0, DRIVER_PROFILE_POLICY.upcomingLimit);
  const upcoming: RideCard[] = [];
  for (const r of open) upcoming.push(cardOf(r, await c.store.getVehicle(r.vehicleId), user.displayName));

  return {
    id: user.id,
    firstName: firstNameOf(user.displayName),
    university: uni?.nameFa ?? null,
    verified: profile?.verificationState === "approved",
    memberSinceYear: instantToJalaliLocal(user.createdAt).jy,
    completedRides: rides.filter((r) => r.status === "completed").length,
    rating: { count: rating.count, avg: rating.avg },
    reviews: rating.count >= MIN_REVIEWS_FOR_AVERAGE ? rating.recent : [],
    upcoming,
  };
}
