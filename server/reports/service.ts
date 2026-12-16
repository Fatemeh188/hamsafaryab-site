import { uuidv7 } from "../lib/uuid7";
import { isUuid } from "../../lib/validation";
import type { Container } from "../auth/context";
import type { ReportTarget, UserRecord } from "../auth/ports";

import { REPORT_CATEGORIES } from "../../lib/report-categories";
export { REPORT_CATEGORIES };
export const REPORT_POLICY = { perDay: 10, minDesc: 10, maxDesc: 1000 } as const;
const TARGETS: readonly ReportTarget[] = ["user", "ride", "group", "review"];

export type CreateReportResult =
  | { ok: true }
  | { ok: false; code: "NOT_FOUND" | "DUPLICATE" | "RATE_LIMITED" | "ACCOUNT_INACTIVE" | "SELF" }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> };

/** آیا گزارش‌دهنده حق دیدن/ارتباط با هدف را دارد؟ (جلوگیری از حدس‌زدن شناسه‌ها). null = نه. */
async function resolveTarget(c: Container, me: string, type: ReportTarget, id: string): Promise<{ owner: string } | null> {
  if (type === "ride") {
    const r = await c.store.getRide(id);
    if (!r || r.status === "draft") return null;
    return { owner: r.driverId };
  }
  if (type === "group") {
    const g = await c.store.getGroup(id);
    return g ? { owner: g.creatorId } : null;
  }
  if (type === "review") {
    const rv = await c.store.getReview(id);
    return rv && rv.revieweeId === me ? { owner: rv.reviewerId } : null; // فقط کسی که درباره‌اش نوشته‌اند
  }
  // user: فقط همسفر هم‌سفر/هم‌گروه (راننده یا مسافر تأییدشده‌ی یک سفر، یا عضو یک گروه)
  if (!(await c.store.findUserById(id))) return null;
  for (const r of await c.store.listRidesByDriver(me, 50)) if ((await c.store.listParticipants(r.id)).some((p) => p.userId === id && p.status === "confirmed")) return { owner: id };
  for (const q of await c.store.listRequestsByPassenger(me, 50)) {
    if (q.status !== "accepted") continue;
    const r = await c.store.getRide(q.rideId);
    if (r?.driverId === id) return { owner: id };
  }
  for (const g of await c.store.listGroupsForUser(me, 30)) {
    const ms = await c.store.listGroupMembers(g.id);
    if (ms.some((m) => m.userId === id && m.status === "confirmed") && ms.some((m) => m.userId === me && m.status === "confirmed")) return { owner: id };
  }
  return null;
}

export async function createReport(c: Container, user: UserRecord, input: unknown): Promise<CreateReportResult> {
  if (user.status !== "active") return { ok: false, code: "ACCOUNT_INACTIVE" };
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  const type = TARGETS.find((x) => x === b.targetType);
  if (!type) fields.targetType = "نوع مورد گزارش نامعتبر است";
  if (typeof b.targetId !== "string" || !isUuid(b.targetId)) fields.targetId = "مورد گزارش نامعتبر است";
  if (typeof b.category !== "string" || !(b.category in REPORT_CATEGORIES)) fields.category = "دسته‌بندی را انتخاب کنید";
  const desc = typeof b.description === "string" ? b.description.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim() : "";
  if (desc.length < REPORT_POLICY.minDesc) fields.description = `توضیح حداقل ${REPORT_POLICY.minDesc} نویسه باشد`;
  if (desc.length > REPORT_POLICY.maxDesc) fields.description = `توضیح حداکثر ${REPORT_POLICY.maxDesc} نویسه باشد`;
  if (Object.keys(fields).length > 0 || !type) return { ok: false, code: "VALIDATION", fields };

  const targetId = b.targetId as string;
  const t = await resolveTarget(c, user.id, type, targetId);
  if (!t) return { ok: false, code: "NOT_FOUND" };
  if (t.owner === user.id || (type === "user" && targetId === user.id)) return { ok: false, code: "SELF" };
  if (!(await c.limiter.hit(`report:${user.id}`, REPORT_POLICY.perDay, 86_400)).allowed) return { ok: false, code: "RATE_LIMITED" };

  const now = c.now();
  const ok = await c.store.createReport({ id: uuidv7(now.getTime()), reporterId: user.id, targetType: type, targetId, category: b.category as string, description: desc, status: "open", moderatorId: null, moderatorNotes: null, createdAt: now, decidedAt: null });
  return ok ? { ok: true } : { ok: false, code: "DUPLICATE" };
}
