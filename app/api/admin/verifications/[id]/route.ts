import { getContainer } from "../../../../../server/container";
import { HttpError, json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { decideVerification, type Decision } from "../../../../../server/users/verification";

export const dynamic = "force-dynamic";

/** `{decision: approve|reject|needs_correction, reason?}` — غیر staff ⇒ ۴۰۴ */
export const POST = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const b = (await readJson(request).catch(() => ({}))) as { decision?: unknown; reason?: unknown };
  const d: Decision | null = b.decision === "approve" || b.decision === "reject" || b.decision === "needs_correction" ? b.decision : null;
  if (!d) throw new HttpError(400, "VALIDATION", "تصمیم نامعتبر است.");
  const r = await decideVerification(c, user, params.id, d, typeof b.reason === "string" ? b.reason : undefined);
  if (r.ok) return json({ ok: true });
  if (r.code === "REASON_REQUIRED") throw new HttpError(400, "VALIDATION", "برای رد یا درخواست اصلاح، دلیل الزامی است.", { fields: { reason: "دلیل الزامی است" } });
  if (r.code === "ALREADY_DECIDED") throw new HttpError(409, "ALREADY_DECIDED", "این مورد قبلاً بررسی شده است.");
  throw new HttpError(404, "NOT_FOUND", "پیدا نشد.");
});
