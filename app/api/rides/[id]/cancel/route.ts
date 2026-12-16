import { getContainer } from "../../../../../server/container";
import { HttpError, json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { cancelRide } from "../../../../../server/rides/service";

export const dynamic = "force-dynamic";

export const POST = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const body = (await readJson(request).catch(() => null)) as { reason?: unknown } | null;
  const r = await cancelRide(c, user.id, params.id, body?.reason);
  if (r.ok) return json({ ride: r.ride });
  if (r.code === "INVALID_STATE") throw new HttpError(409, "INVALID_STATE", "این سفر قابل لغو نیست.");
  throw new HttpError(404, "NOT_FOUND", "سفر پیدا نشد.");
});
