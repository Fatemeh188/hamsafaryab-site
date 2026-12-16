import { uuidv7 } from "../lib/uuid7";
import { isUuid } from "../../lib/validation";
import type { Container } from "../auth/context";
import type { AuditEntry, ReportRecord, ReportStatus, UserRecord } from "../auth/ports";
import { revokeAllForUser } from "../auth/session";
import { notify } from "../notifications/service";
import { firstName } from "../rides/public";
import { REPORT_CATEGORIES } from "../reports/service";

export const isStaff = (u: UserRecord | null): u is UserRecord => !!u && u.status === "active" && (u.role === "moderator" || u.role === "admin");
export const isAdmin = (u: UserRecord | null): u is UserRecord => !!u && u.status === "active" && u.role === "admin";

export const MODERATION_POLICY = { moderatorMaxSuspendDays: 7, adminMaxSuspendDays: 365, notesMin: 3, notesMax: 500 } as const;

export type AdminResult<T = null> = { ok: true; value: T } | { ok: false; code: "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "VALIDATION"; fields?: Record<string, string> };
const NF = { ok: false, code: "NOT_FOUND" } as const;
const val = (fields: Record<string, string>) => ({ ok: false, code: "VALIDATION", fields }) as const;

async function audit(c: Container, actor: UserRecord, e: Omit<AuditEntry, "id" | "actorId" | "createdAt">): Promise<void> {
  const now = c.now();
  await c.store.appendAudit({ id: uuidv7(now.getTime()), actorId: actor.id, createdAt: now, ...e });
}

const cleanNotes = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim() : "";
  return s.length >= MODERATION_POLICY.notesMin && s.length <= MODERATION_POLICY.notesMax ? s : null;
};

export interface ReportView {
  id: string;
  status: ReportStatus;
  category: string;
  categoryLabel: string;
  description: string;
  createdAt: string;
  reporterFirstName: string;
  target: { type: string; id: string; summary: string; subjectUserId: string | null };
  moderatorNotes: string | null;
}

async function toReportView(c: Container, r: ReportRecord): Promise<ReportView> {
  let summary = "(مورد حذف شده)";
  let subject: string | null = null;
  if (r.targetType === "ride") {
    const x = await c.store.getRide(r.targetId);
    if (x) { summary = `سفر ${x.originLabel} ← ${x.destLabel}`; subject = x.driverId; }
  } else if (r.targetType === "group") {
    const x = await c.store.getGroup(r.targetId);
    if (x) { summary = `گروه ${x.originLabel} ← ${x.destLabel}`; subject = x.creatorId; }
  } else if (r.targetType === "review") {
    const x = await c.store.getReview(r.targetId);
    if (x) { summary = `نظر (${x.rating}/۵، ${x.status === "hidden" ? "پنهان" : "قابل‌مشاهده"}): ${x.comment ?? "بدون متن"}`; subject = x.reviewerId; }
  } else {
    const u = await c.store.findUserById(r.targetId);
    if (u) { summary = `کاربر ${firstName(u.displayName)}${u.status !== "active" ? " (تعلیق)" : ""}`; subject = u.id; }
  }
  return {
    id: r.id,
    status: r.status,
    category: r.category,
    categoryLabel: (REPORT_CATEGORIES as Record<string, string>)[r.category] ?? r.category,
    description: r.description,
    createdAt: r.createdAt.toISOString(),
    reporterFirstName: firstName((await c.store.findUserById(r.reporterId))?.displayName ?? null),
    target: { type: r.targetType, id: r.targetId, summary, subjectUserId: subject },
    moderatorNotes: r.moderatorNotes,
  };
}

export async function listReportsForStaff(c: Container, staff: UserRecord, status: "open" | "all"): Promise<AdminResult<ReportView[]>> {
  if (!isStaff(staff)) return NF;
  const rows = await c.store.listReports(status === "open" ? ["open", "in_review"] : null, 50);
  return { ok: true, value: await Promise.all(rows.map((r) => toReportView(c, r))) };
}

const FROM: Record<"in_review" | "resolved" | "dismissed", ReportStatus[]> = { in_review: ["open"], resolved: ["open", "in_review"], dismissed: ["open", "in_review"] };

export async function decideReport(c: Container, staff: UserRecord, id: string, input: unknown): Promise<AdminResult<ReportView>> {
  if (!isStaff(staff) || !isUuid(id)) return NF;
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const status = b.status === "in_review" || b.status === "resolved" || b.status === "dismissed" ? b.status : null;
  if (!status) return val({ status: "وضعیت نامعتبر است" });
  const notes = cleanNotes(b.notes);
  if (status !== "in_review" && !notes) return val({ notes: `یادداشت رسیدگی (${MODERATION_POLICY.notesMin} تا ${MODERATION_POLICY.notesMax} نویسه) الزامی است` });
  const before = await c.store.getReport(id);
  if (!before) return NF;
  const now = c.now();
  const upd = await c.store.updateReport(id, FROM[status], { status, moderatorId: staff.id, moderatorNotes: notes ?? before.moderatorNotes, decidedAt: status === "in_review" ? null : now });
  if (!upd) return { ok: false, code: "CONFLICT" };
  await audit(c, staff, { action: `report.${status}`, targetType: "report", targetId: id, before: { status: before.status }, after: { status }, reason: notes });
  if (status !== "in_review") await notify(c, before.reporterId, "report_resolved", {});
  return { ok: true, value: await toReportView(c, upd) };
}

/** تعلیق: ناظر حداکثر ۷ روز؛ ادمین تا ۳۶۵ روز یا دائمی (days=0). حساب‌های staff فقط توسط ادمین و نه ادمین دیگر. */
export async function suspendUser(c: Container, staff: UserRecord, userId: string, input: unknown): Promise<AdminResult> {
  if (!isStaff(staff) || !isUuid(userId)) return NF;
  const target = await c.store.findUserById(userId);
  if (!target) return NF;
  if (target.id === staff.id || target.role === "admin" || (target.role === "moderator" && staff.role !== "admin")) return { ok: false, code: "FORBIDDEN" };
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const days = typeof b.days === "number" && Number.isInteger(b.days) ? b.days : typeof b.days === "string" && /^\d{1,3}$/.test(b.days) ? Number(b.days) : NaN;
  const reason = cleanNotes(b.reason);
  const fields: Record<string, string> = {};
  const max = staff.role === "admin" ? MODERATION_POLICY.adminMaxSuspendDays : MODERATION_POLICY.moderatorMaxSuspendDays;
  const permanent = days === 0 && staff.role === "admin";
  if (!permanent && !(days >= 1 && days <= max)) fields.days = `مدت تعلیق ۱ تا ${max} روز${staff.role === "admin" ? " (یا ۰ برای دائمی)" : ""} است`;
  if (!reason) fields.reason = "دلیل تعلیق (حداقل ۳ نویسه) الزامی است";
  if (Object.keys(fields).length > 0 || !reason) return val(fields);
  const until = permanent ? null : new Date(c.now().getTime() + days * 86_400_000);
  await c.store.setUserSuspension(userId, "suspended", until, reason);
  await revokeAllForUser(c, userId); // نشست‌ها فوراً قطع می‌شود
  await audit(c, staff, { action: "user.suspend", targetType: "user", targetId: userId, before: { status: target.status }, after: { status: "suspended", until: until?.toISOString() ?? "permanent" }, reason });
  return { ok: true, value: null };
}

export async function reinstateUser(c: Container, staff: UserRecord, userId: string, input: unknown): Promise<AdminResult> {
  if (!isAdmin(staff) || !isUuid(userId)) return staff && isStaff(staff) ? { ok: false, code: "FORBIDDEN" } : NF;
  const target = await c.store.findUserById(userId);
  if (!target) return NF;
  if (target.status !== "suspended") return { ok: false, code: "CONFLICT" };
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const reason = cleanNotes(b.reason);
  if (!reason) return val({ reason: "دلیل (حداقل ۳ نویسه) الزامی است" });
  await c.store.setUserSuspension(userId, "active", null, null);
  await audit(c, staff, { action: "user.reinstate", targetType: "user", targetId: userId, before: { status: "suspended" }, after: { status: "active" }, reason });
  return { ok: true, value: null };
}

/** پنهان/آشکارکردن نظر — فقط staff، با دلیل و ممیزی */
export async function setReviewVisibility(c: Container, staff: UserRecord, reviewId: string, input: unknown): Promise<AdminResult> {
  if (!isStaff(staff) || !isUuid(reviewId)) return NF;
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const status = b.status === "hidden" || b.status === "visible" ? b.status : null;
  const reason = cleanNotes(b.reason);
  if (!status) return val({ status: "وضعیت نامعتبر است" });
  if (!reason) return val({ reason: "دلیل (حداقل ۳ نویسه) الزامی است" });
  const before = await c.store.getReview(reviewId);
  if (!before) return NF;
  await c.store.setReviewStatus(reviewId, status);
  await audit(c, staff, { action: `review.${status}`, targetType: "review", targetId: reviewId, before: { status: before.status }, after: { status }, reason });
  return { ok: true, value: null };
}

export interface AuditView { id: string; actorFirstName: string; action: string; targetType: string; targetId: string; reason: string | null; createdAt: string }

/** لاگ ممیزی: فقط ادمین؛ ناظر ⇒ ۴۰۴. مقادیر before/after برای نمایش برنمی‌گردند (ممکن است PII داشته باشند). */
export async function listAuditLogs(c: Container, admin: UserRecord, limit = 100): Promise<AdminResult<AuditView[]>> {
  if (!isAdmin(admin)) return NF;
  const rows = await c.store.listAudit(Math.min(Math.max(limit, 1), 200));
  const out: AuditView[] = [];
  for (const e of rows) out.push({ id: e.id, actorFirstName: firstName((await c.store.findUserById(e.actorId))?.displayName ?? null), action: e.action, targetType: e.targetType, targetId: e.targetId, reason: e.reason ?? null, createdAt: e.createdAt.toISOString() });
  return { ok: true, value: out };
}

export interface QueueItem { submissionId: string; submittedAt: string; displayName: string; university: string | null; fieldOfStudy: string | null; documents: Array<{ id: string }> }

/** صف بررسی مدارک. شماره دانشجویی/موبایل هرگز در پاسخ نیست. */
export async function listVerificationQueue(c: Container, staff: UserRecord): Promise<AdminResult<QueueItem[]>> {
  if (!isStaff(staff)) return NF;
  const subs = await c.store.listPendingSubmissions(30);
  const out: QueueItem[] = [];
  for (const s of subs) {
    const [u, p, docs] = await Promise.all([c.store.findUserById(s.userId), c.store.getProfile(s.userId), c.store.getDocumentsForSubmission(s.id)]);
    const uni = p ? await c.store.getUniversity(p.universityId) : null;
    out.push({ submissionId: s.id, submittedAt: s.submittedAt.toISOString(), displayName: u?.displayName ?? "—", university: uni?.nameFa ?? null, fieldOfStudy: p?.fieldOfStudy ?? null, documents: docs.map((d) => ({ id: d.id })) });
  }
  return { ok: true, value: out };
}

export async function adminCounts(c: Container, staff: UserRecord): Promise<AdminResult<{ openReports: number; pendingVerifications: number }>> {
  if (!isStaff(staff)) return NF;
  return { ok: true, value: { openReports: (await c.store.listReports(["open", "in_review"], 200)).length, pendingVerifications: (await c.store.listPendingSubmissions(200)).length } };
}
