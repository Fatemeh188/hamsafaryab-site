import { uuidv7 } from "../lib/uuid7";
import { isUuid } from "../../lib/validation";
import { validateNotes } from "../../lib/validation/rides";
import type { Container } from "../auth/context";
import type { RideRecord, UserRecord } from "../auth/ports";
import { firstName } from "../rides/public";
import { notify } from "../notifications/service";

export const REVIEW_POLICY = { windowDays: 14, maxComment: 500, perDay: 30, listLimit: 10 } as const;
/** حداقل تعداد نظر برای نمایش میانگین (و نظرهای تکی در نمایه‌ی عمومی) */
export const MIN_REVIEWS_FOR_AVERAGE = 3;
const DAY = 86_400_000;

export interface Reviewable {
  rideId: string;
  route: string;
  targets: Array<{ userId: string; firstName: string; role: "driver" | "passenger"; reviewed: boolean }>;
}

/** سفر پایان‌یافته، در بازه‌ی ۱۴ روزه، و کاربر شرکت‌کننده (راننده یا مسافر تأییدشده). وگرنه null (۴۰۴). */
async function eligibility(c: Container, userId: string, rideId: string): Promise<{ ride: RideRecord; peers: Array<{ id: string; role: "driver" | "passenger" }> } | null> {
  if (!isUuid(rideId)) return null;
  const ride = await c.store.getRide(rideId);
  if (!ride || ride.status !== "completed") return null;
  const doneAt = ride.completedAt ?? ride.departureAt;
  if (c.now().getTime() > doneAt.getTime() + REVIEW_POLICY.windowDays * DAY) return null;
  const passengers = (await c.store.listParticipants(rideId)).filter((p) => p.status === "confirmed").map((p) => p.userId);
  if (userId === ride.driverId) return { ride, peers: passengers.map((id) => ({ id, role: "passenger" as const })) };
  if (!passengers.includes(userId)) return null;
  // مسافر فقط راننده را ارزیابی می‌کند
  return { ride, peers: [{ id: ride.driverId, role: "driver" as const }] };
}

export async function listReviewables(c: Container, user: UserRecord, rideId: string): Promise<Reviewable | null> {
  const e = await eligibility(c, user.id, rideId);
  if (!e) return null;
  const done = new Set((await c.store.listReviewsByRide(rideId)).filter((r) => r.reviewerId === user.id).map((r) => r.revieweeId));
  const targets: Reviewable["targets"] = [];
  for (const p of e.peers) targets.push({ userId: p.id, firstName: firstName((await c.store.findUserById(p.id))?.displayName ?? null), role: p.role, reviewed: done.has(p.id) });
  return { rideId, route: `${e.ride.originLabel} ← ${e.ride.destLabel}`, targets };
}

export type CreateReviewResult =
  | { ok: true }
  | { ok: false; code: "NOT_FOUND" | "DUPLICATE" | "RATE_LIMITED" | "ACCOUNT_INACTIVE" }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> };

export async function createReview(c: Container, user: UserRecord, rideId: string, input: unknown): Promise<CreateReviewResult> {
  if (user.status !== "active") return { ok: false, code: "ACCOUNT_INACTIVE" };
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const e = await eligibility(c, user.id, rideId);
  if (!e) return { ok: false, code: "NOT_FOUND" };
  const revieweeId = typeof b.revieweeId === "string" ? b.revieweeId : "";
  if (!e.peers.some((p) => p.id === revieweeId)) return { ok: false, code: "NOT_FOUND" };

  const fields: Record<string, string> = {};
  const rating = typeof b.rating === "number" ? b.rating : typeof b.rating === "string" && /^[1-5]$/.test(b.rating) ? Number(b.rating) : NaN;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fields.rating = "امتیاز باید بین ۱ تا ۵ باشد";
  const comment = validateNotes(b.comment, REVIEW_POLICY.maxComment);
  if (!comment.ok) fields.comment = comment.error;
  if (Object.keys(fields).length > 0 || !comment.ok) return { ok: false, code: "VALIDATION", fields };

  if (!(await c.limiter.hit(`review:${user.id}`, REVIEW_POLICY.perDay, 86_400)).allowed) return { ok: false, code: "RATE_LIMITED" };
  const now = c.now();
  const created = await c.store.createReview({ id: uuidv7(now.getTime()), rideId, reviewerId: user.id, revieweeId, rating, comment: comment.value, status: "visible", createdAt: now });
  if (!created) return { ok: false, code: "DUPLICATE" };
  // هویت نظردهنده و متن نظر در اعلان نمی‌آید
  await notify(c, revieweeId, "review_received", { rideId, route: `${e.ride.originLabel} ← ${e.ride.destLabel}` });
  return { ok: true };
}

export interface RatingView {
  count: number;
  avg: number | null;
  recent: Array<{ rating: number; comment: string | null; reviewerFirstName: string; createdAt: string }>;
}

/** نمای عمومی امتیاز: فقط نظرهای visible؛ نام کوچک نظردهنده؛ میانگین فقط با حداقل ۳ نظر نمایش داده می‌شود */
export async function getRating(c: Container, userId: string, withRecent = true): Promise<RatingView> {
  const [sum, rows] = await Promise.all([c.store.ratingSummary(userId), withRecent ? c.store.listReviewsAbout(userId, false, REVIEW_POLICY.listLimit) : Promise.resolve([])]);
  const recent = [];
  for (const r of rows) recent.push({ rating: r.rating, comment: r.comment, reviewerFirstName: firstName((await c.store.findUserById(r.reviewerId))?.displayName ?? null), createdAt: r.createdAt.toISOString() });
  return { count: sum.count, avg: sum.count >= MIN_REVIEWS_FOR_AVERAGE && sum.avg !== null ? Math.round(sum.avg * 10) / 10 : null, recent };
}
