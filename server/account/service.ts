import { ACCOUNT_POLICY, DELETE_CONFIRM_PHRASE, normalizeConfirm } from "../../lib/account";
import { isUuid } from "../../lib/validation";
import type { Container } from "../auth/context";
import type { UserRecord } from "../auth/ports";
import { confirmOtpForUser } from "../auth/otp";
import { decryptField, randomToken } from "../crypto";
import { uuidv7 } from "../lib/uuid7";

const DAY = 86_400_000;
const tryDecrypt = (c: Container, token: string | null | undefined): string | null => {
  if (!token) return null;
  try {
    return decryptField(token, c.secrets.fieldKey);
  } catch {
    return null;
  }
};

export interface ActiveTrips {
  rides: number;
  groups: number;
}

/**
 * «فعال» یعنی: سفر منتشرشده‌ی خودم (راننده)، یا سفر منتشرشده‌ای که درخواستم در آن تأیید شده (مسافر)،
 * یا گروه تاکسی باز/آماده/سفارش‌داده‌شده‌ای که سازنده یا عضو تأییدشده‌اش هستم. تا بسته نشوند حذف ممکن نیست.
 */
export async function activeTrips(c: Container, userId: string): Promise<ActiveTrips> {
  let rides = 0;
  for (const r of await c.store.listRidesByDriver(userId, ACCOUNT_POLICY.maxExportRows)) if (r.status === "published") rides++;
  for (const q of await c.store.listRequestsByPassenger(userId, ACCOUNT_POLICY.maxExportRows)) {
    if (q.status !== "accepted") continue;
    if ((await c.store.getRide(q.rideId))?.status === "published") rides++;
  }
  let groups = 0;
  for (const g of await c.store.listGroupsForUser(userId, 200)) {
    if (g.status !== "open" && g.status !== "ready" && g.status !== "ordered") continue;
    if (g.creatorId === userId || (await c.store.getGroupMember(g.id, userId))?.status === "confirmed") groups++;
  }
  return { rides, groups };
}

export interface DeletionStatus {
  scheduledAt: string;
  requestedAt: string;
}

export async function getDeletionStatus(c: Container, user: UserRecord): Promise<DeletionStatus | null> {
  if (user.status !== "active") return null;
  const d = await c.store.getAccountDeletion(user.id);
  return d ? { scheduledAt: d.scheduledAt.toISOString(), requestedAt: d.requestedAt.toISOString() } : null;
}

export type RequestDeletionResult =
  | { ok: true; scheduledAt: string }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> }
  | { ok: false; code: "INVALID_CODE" | "ACCOUNT_INACTIVE" | "NOT_ALLOWED" }
  | { ok: false; code: "RATE_LIMITED"; retryAfterSec: number }
  | { ok: false; code: "ACTIVE_TRIPS"; rides: number; groups: number };

/**
 * درخواست حذف حساب. شرایط: حساب فعال (تعلیق‌شده‌ها نه، تا با حذف از تعلیق فرار نکنند)، نقش دانشجو (ناظر/مدیر ابتدا باید نقشش برداشته شود)،
 * بدون سفر/گروه فعال، عبارت تأیید درست، و کد پیامکیِ تازه به شماره‌ی خودِ کاربر.
 * نتیجه فقط «زمان‌بندی» است؛ حذف واقعی ۷ روز بعد توسط کرون انجام می‌شود و تا آن موقع قابل لغو است.
 */
export async function requestDeletion(c: Container, user: UserRecord, input: { code?: unknown; confirm?: unknown; ip: string }): Promise<RequestDeletionResult> {
  if (user.status !== "active") return { ok: false, code: user.status === "suspended" ? "NOT_ALLOWED" : "ACCOUNT_INACTIVE" };
  if (user.role !== "student") return { ok: false, code: "NOT_ALLOWED" };
  const existing = await c.store.getAccountDeletion(user.id);
  if (existing) return { ok: true, scheduledAt: existing.scheduledAt.toISOString() }; // idempotent

  const lim = await c.limiter.hit(`account:delete:${user.id}`, ACCOUNT_POLICY.deleteAttemptsPerHour, 3600);
  if (!lim.allowed) return { ok: false, code: "RATE_LIMITED", retryAfterSec: lim.retryAfterSec };

  if (typeof input.confirm !== "string" || normalizeConfirm(input.confirm) !== DELETE_CONFIRM_PHRASE) {
    return { ok: false, code: "VALIDATION", fields: { confirm: `برای تأیید، عبارت «${DELETE_CONFIRM_PHRASE}» را دقیقاً بنویسید` } };
  }
  const trips = await activeTrips(c, user.id);
  if (trips.rides > 0 || trips.groups > 0) return { ok: false, code: "ACTIVE_TRIPS", ...trips };

  const otp = await confirmOtpForUser(c, user, { code: input.code, ip: input.ip });
  if (otp.status === "rate_limited") return { ok: false, code: "RATE_LIMITED", retryAfterSec: otp.retryAfterSec };
  if (otp.status !== "ok") return { ok: false, code: "INVALID_CODE" };

  const now = c.now();
  const scheduledAt = new Date(now.getTime() + ACCOUNT_POLICY.graceDays * DAY);
  await c.store.scheduleAccountDeletion(user.id, now, scheduledAt);
  c.log.info("account.deletion_scheduled", { userId: user.id });
  return { ok: true, scheduledAt: scheduledAt.toISOString() };
}

/** لغو در مهلت پشیمانی. idempotent: false یعنی زمان‌بندی فعالی نبود. */
export async function cancelDeletion(c: Container, user: UserRecord): Promise<boolean> {
  if (user.status !== "active") return false;
  const ok = await c.store.cancelAccountDeletion(user.id);
  if (ok) c.log.info("account.deletion_cancelled", { userId: user.id });
  return ok;
}

export type PurgeOutcome = "deleted" | "cancelled_active_trips" | "cancelled_ineligible" | "failed";

/**
 * اجرای حذف برای یک کاربر (فقط از کرون). ابتدا همه‌ی شرط‌ها دوباره بررسی می‌شود چون در ۷ روز مهلت ممکن است چیزی عوض شده باشد:
 * تعلیق شده (مشمول فرار از تعلیق نشود) یا نقش گرفته یا سفر/گروه فعال پیدا کرده ⇒ زمان‌بندی لغو می‌شود (با اعلان برای حالت سفر فعال).
 * فایل‌های مدارک از ذخیره‌ساز پاک می‌شوند و بعد ناشناس‌سازی دیتابیس در یک تراکنش؛ اگر وسط کار خطا شود، اجرای بعدی کرون ادامه می‌دهد.
 */
export async function purgeAccount(c: Container, userId: string): Promise<PurgeOutcome> {
  if (!isUuid(userId)) return "failed";
  const now = c.now();
  const user = await c.store.findUserById(userId);
  if (!user || user.status !== "active" || user.role !== "student") {
    await c.store.cancelAccountDeletion(userId);
    return "cancelled_ineligible";
  }
  const trips = await activeTrips(c, userId);
  if (trips.rides > 0 || trips.groups > 0) {
    await c.store.cancelAccountDeletion(userId);
    await c.store.createNotification({ id: uuidv7(now.getTime()), userId, kind: "account_deletion_cancelled", data: {}, readAt: null, createdAt: now });
    return "cancelled_active_trips";
  }
  try {
    for (const key of await c.store.listUserDocumentKeys(userId)) await c.storage.delete(key);
    await c.store.anonymizeUser(userId, `deleted:${randomToken(24)}`, now);
  } catch {
    c.log.error("account.purge_failed", { userId });
    return "failed";
  }
  c.log.info("account.purged", { userId });
  return "deleted";
}

/** برای کرون روزانه */
export async function processDueDeletions(c: Container): Promise<{ deleted: number; cancelled: number; failed: number }> {
  const out = { deleted: 0, cancelled: 0, failed: 0 };
  for (const id of await c.store.listDueAccountDeletions(c.now(), 50)) {
    const r = await purgeAccount(c, id);
    if (r === "deleted") out.deleted++;
    else if (r === "failed") out.failed++;
    else out.cancelled++;
  }
  return out;
}

// ---------------- دانلود داده‌های من ----------------

export type ExportResult = { ok: true; data: Record<string, unknown> } | { ok: false; code: "RATE_LIMITED" | "ACCOUNT_INACTIVE" };

/**
 * فایل JSON داده‌های خودِ کاربر. فقط داده‌ی خود او (شماره، شماره‌ی دانشجویی و پلاک خودش رمزگشایی می‌شوند).
 * داده‌ی شخصی دیگران (نام کامل/شماره‌ی راننده‌ها و مسافران، نام نظردهندگان) و تصویر کارت و یادداشت‌های ناظران نیست.
 */
export async function buildDataExport(c: Container, user: UserRecord): Promise<ExportResult> {
  if (user.status !== "active") return { ok: false, code: "ACCOUNT_INACTIVE" };
  if (!(await c.limiter.hit(`account:export:${user.id}`, ACCOUNT_POLICY.exportsPerDay, 86_400)).allowed) return { ok: false, code: "RATE_LIMITED" };
  const L = ACCOUNT_POLICY.maxExportRows;
  const [profile, submission, vehicles, rides, requests, groups, written, received, messages, reports, notifs, saved] = await Promise.all([
    c.store.getProfile(user.id),
    c.store.getLatestSubmission(user.id),
    c.store.listVehicles(user.id),
    c.store.listRidesByDriver(user.id, L),
    c.store.listRequestsByPassenger(user.id, L),
    c.store.listGroupsForUser(user.id, 200),
    c.store.listReviewsByReviewer(user.id, L),
    c.store.listReviewsAbout(user.id, true, L),
    c.store.listMessagesBySender(user.id, L),
    c.store.listReportsByReporter(user.id, L),
    c.store.listNotifications(user.id, L),
    c.store.listSavedRideIds(user.id, L),
  ]);
  const uni = profile ? await c.store.getUniversity(profile.universityId) : null;
  const rideSummaries = new Map<string, { origin: string; destination: string; departureAt: Date } | null>();
  for (const q of requests) {
    if (rideSummaries.has(q.rideId)) continue;
    const r = await c.store.getRide(q.rideId);
    rideSummaries.set(q.rideId, r ? { origin: r.originLabel, destination: r.destLabel, departureAt: r.departureAt } : null);
  }
  const deletion = await c.store.getAccountDeletion(user.id);
  return {
    ok: true,
    data: {
      format: "hamsafaryab-data-export",
      version: 1,
      exportedAt: c.now().toISOString(),
      account: { id: user.id, phone: tryDecrypt(c, user.phoneEnc), displayName: user.displayName, role: user.role, status: user.status, createdAt: user.createdAt.toISOString(), deletionScheduledAt: deletion?.scheduledAt.toISOString() ?? null },
      profile: profile ? { university: uni?.nameFa ?? null, fieldOfStudy: profile.fieldOfStudy, studentNumber: tryDecrypt(c, profile.studentNumberEnc), verificationState: profile.verificationState, verifiedAt: profile.verifiedAt?.toISOString() ?? null } : null,
      verification: submission ? { status: submission.status, decisionReason: submission.decisionReason, submittedAt: submission.submittedAt.toISOString(), reviewedAt: submission.reviewedAt?.toISOString() ?? null } : null,
      vehicles: vehicles.map((v) => ({ id: v.id, makeModel: v.makeModel, year: v.year, color: v.color, plate: tryDecrypt(c, v.plateEnc), seatCapacity: v.seatCapacity, category: v.category, status: v.status })),
      ridesAsDriver: rides.map((r) => ({ id: r.id, origin: r.originLabel, destination: r.destLabel, pickupArea: r.pickupArea, pickupDetails: r.pickupDetails, notes: r.notes, departureAt: r.departureAt.toISOString(), seatsTotal: r.seatsTotal, fareToman: r.fareToman, status: r.status, cancelReason: r.cancelReason, createdAt: r.createdAt.toISOString() })),
      requestsAsPassenger: requests.map((q) => ({ id: q.id, rideId: q.rideId, seats: q.seats, status: q.status, message: q.message, createdAt: q.createdAt.toISOString(), ride: rideSummaries.get(q.rideId) ? { ...rideSummaries.get(q.rideId)!, departureAt: rideSummaries.get(q.rideId)!.departureAt.toISOString() } : null })),
      taxiGroups: groups.map((g) => ({ id: g.id, origin: g.originLabel, destination: g.destLabel, departureAt: g.departureAt.toISOString(), status: g.status, role: g.creatorId === user.id ? "creator" : "member" })),
      reviewsWritten: written.map((r) => ({ rideId: r.rideId, rating: r.rating, comment: r.comment, status: r.status, createdAt: r.createdAt.toISOString() })),
      reviewsReceived: received.map((r) => ({ rideId: r.rideId, rating: r.rating, comment: r.comment, status: r.status, createdAt: r.createdAt.toISOString() })),
      messagesSent: messages.map((m) => ({ kind: m.kind, targetId: m.targetId, body: m.body, createdAt: m.createdAt.toISOString() })),
      reportsFiled: reports.map((r) => ({ targetType: r.targetType, category: r.category, description: r.description, status: r.status, createdAt: r.createdAt.toISOString() })),
      notifications: notifs.map((n) => ({ kind: n.kind, read: n.readAt !== null, createdAt: n.createdAt.toISOString() })),
      savedRideIds: saved,
      notIncluded: [
        "تصویر کارت دانشجویی (فقط تا ۳۰ روز پس از تصمیم ناظر نگه‌داری می‌شود)",
        "اطلاعات شخصی کاربران دیگر (نام کامل، شماره‌ی تماس) و نام نظردهندگان",
        "یادداشت‌های ناظران و سابقه‌ی ممیزی کارکنان",
        "نشست‌های ورود و کدهای ورود",
      ],
    },
  };
}
