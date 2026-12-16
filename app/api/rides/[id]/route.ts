import { getContainer } from "../../../../server/container";
import { HttpError, json, optionalUser, readJson, requireUser, routeWithParams } from "../../../../server/http";
import { getRideDetail } from "../../../../server/rides/public";
import { updateRide } from "../../../../server/rides/service";

export const dynamic = "force-dynamic";
type P = { id: string };

/** جزئیات: سفر باز = عمومی؛ بقیه فقط ذی‌نفع‌ها؛ غیر از آن ۴۰۴ */
export const GET = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const ride = await getRideDetail(c, params.id, await optionalUser(c, request));
  if (!ride) throw new HttpError(404, "NOT_FOUND", "سفر پیدا نشد.");
  return json({ ride });
});

export const PATCH = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await updateRide(c, user.id, params.id, await readJson(request));
  if (r.ok) return json({ ride: r.ride });
  if (r.code === "VALIDATION") throw new HttpError(400, "VALIDATION", "اطلاعات نامعتبر است.", { fields: r.fields });
  if (r.code === "SEATS_LOCKED") throw new HttpError(409, "SEATS_LOCKED", "پس از رزرو صندلی، تغییر ظرفیت ممکن نیست.");
  if (r.code === "INVALID_STATE") throw new HttpError(409, "INVALID_STATE", "این سفر دیگر قابل ویرایش نیست.");
  throw new HttpError(404, "NOT_FOUND", "سفر پیدا نشد.");
});
