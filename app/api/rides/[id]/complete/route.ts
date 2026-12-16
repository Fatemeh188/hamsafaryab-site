import { getContainer } from "../../../../../server/container";
import { HttpError, json, requireUser, routeWithParams } from "../../../../../server/http";
import { completeRide } from "../../../../../server/rides/service";

export const dynamic = "force-dynamic";

export const POST = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await completeRide(c, user.id, params.id);
  if (r.ok) return json({ ride: r.ride });
  if (r.code === "INVALID_STATE") throw new HttpError(409, "INVALID_STATE", "این سفر هنوز آغاز نشده یا قابل پایان نیست.");
  throw new HttpError(404, "NOT_FOUND", "سفر پیدا نشد.");
});
