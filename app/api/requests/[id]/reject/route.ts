import { getContainer } from "../../../../../server/container";
import { HttpError, json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { decideRequest } from "../../../../../server/requests/service";

export const dynamic = "force-dynamic";

export const POST = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const body = (await readJson(request).catch(() => null)) as { reason?: unknown } | null;
  const r = await decideRequest(c, user, params.id, "reject", body?.reason);
  if (r.ok) return json({ request: r.request });
  if (r.code === "VALIDATION") throw new HttpError(400, "VALIDATION", "دلیل نامعتبر است.", { fields: r.fields });
  if (r.code === "RIDE_FULL") throw new HttpError(409, "RIDE_FULL", "ظرفیت سفر برای این درخواست کافی نیست.");
  if (r.code === "INVALID_STATE") throw new HttpError(409, "INVALID_STATE", "وضعیت این درخواست اجازه‌ی این عمل را نمی‌دهد.");
  throw new HttpError(404, "NOT_FOUND", "درخواست پیدا نشد.");
});
