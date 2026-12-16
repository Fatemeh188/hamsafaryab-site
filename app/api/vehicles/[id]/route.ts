import { getContainer } from "../../../../server/container";
import { HttpError, json, readJson, requireUser, routeWithParams } from "../../../../server/http";
import { deleteVehicle, updateVehicle } from "../../../../server/vehicles/service";

export const dynamic = "force-dynamic";
type P = { id: string };

export const PATCH = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await updateVehicle(c, user.id, params.id, await readJson(request));
  if (r.ok) return json({ vehicle: r.vehicle });
  if (r.code === "VALIDATION") throw new HttpError(400, "VALIDATION", "اطلاعات خودرو نامعتبر است.", { fields: r.fields });
  if (r.code === "HAS_UPCOMING_RIDES") throw new HttpError(409, "HAS_UPCOMING_RIDES", "این خودرو سفر آینده دارد؛ ابتدا سفرها را لغو کنید.");
  throw new HttpError(404, "NOT_FOUND", "خودرو پیدا نشد.");
});

export const DELETE = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await deleteVehicle(c, user.id, params.id);
  if (r.ok) return json({ ok: true });
  if (r.code === "HAS_UPCOMING_RIDES") throw new HttpError(409, "HAS_UPCOMING_RIDES", "این خودرو سفر آینده دارد؛ ابتدا سفرها را لغو کنید.");
  throw new HttpError(404, "NOT_FOUND", "خودرو پیدا نشد.");
});
