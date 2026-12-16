import { getContainer } from "../../../server/container";
import { HttpError, json, readJson, requireUser, route } from "../../../server/http";
import { createVehicle, listVehicles } from "../../../server/vehicles/service";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json({ vehicles: await listVehicles(c, user.id) });
});

export const POST = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const r = await createVehicle(c, user.id, await readJson(request));
  if (r.ok) return json({ vehicle: r.vehicle }, { status: 201 });
  if (r.code === "VALIDATION") throw new HttpError(400, "VALIDATION", "اطلاعات خودرو نامعتبر است.", { fields: r.fields });
  if (r.code === "LIMIT_REACHED") throw new HttpError(409, "VEHICLE_LIMIT", "حداکثر ۳ خودرو می‌توانید ثبت کنید.");
  throw new HttpError(400, "BAD_REQUEST", "درخواست نامعتبر است.");
});
