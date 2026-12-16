import type { Container } from "../auth/context";
import { getPublicDriverProfile } from "../drivers/public";

/**
 * داده‌ی صفحه‌ی اول — فقط شمارش‌های تجمیعی و نظرهای واقعی و عمومی (همان قاعده‌ی نمایه‌ی راننده: راننده با ≥۳ نظر).
 * هیچ عدد یا نظر ساختگی تولید نمی‌شود؛ اگر داده نباشد، بخش مربوط نمایش داده نمی‌شود.
 */
export interface HomeHighlights {
  stats: { openRides: number; completedRides: number; members: number } | null;
  reviews: Array<{ rating: number; comment: string; reviewerFirstName: string; driverId: string; driverFirstName: string }>;
}

export const HOME_POLICY = { driverScan: 40, maxReviews: 3, minRating: 4, minStatsTotal: 5 } as const;

export async function getHomeHighlights(c: Container): Promise<HomeHighlights> {
  const empty: HomeHighlights = { stats: null, reviews: [] };
  try {
    const [rideStatus, userStatus] = await Promise.all([c.store.countByStatus("rides"), c.store.countByStatus("users")]);
    const { rows } = await c.store.searchRides({ minSeats: 1, sort: "soonest" }, c.now(), 0, HOME_POLICY.driverScan);
    const openRides = rows.length;
    const members = userStatus.active ?? 0;
    const completedRides = rideStatus.completed ?? 0;

    const seen = new Set<string>();
    const reviews: HomeHighlights["reviews"] = [];
    for (const { ride } of rows) {
      if (reviews.length >= HOME_POLICY.maxReviews) break;
      if (seen.has(ride.driverId)) continue;
      seen.add(ride.driverId);
      const p = await getPublicDriverProfile(c, ride.driverId);
      const best = p?.reviews.find((r) => r.rating >= HOME_POLICY.minRating && r.comment && r.comment.trim().length >= 10);
      if (p && best?.comment) reviews.push({ rating: best.rating, comment: best.comment, reviewerFirstName: best.reviewerFirstName, driverId: p.id, driverFirstName: p.firstName });
    }
    return { stats: openRides + completedRides >= HOME_POLICY.minStatsTotal ? { openRides, completedRides, members } : null, reviews };
  } catch {
    return empty;
  }
}
