import { getContainer } from "../../../../server/container";
import { HttpError, json, optionalUser, readJson, requireUser, routeWithParams } from "../../../../server/http";
import { getGroupDetail, updateGroupStatus } from "../../../../server/groups/service";
import { groupError } from "../../../../server/groups/http";

export const dynamic = "force-dynamic";
type P = { id: string };

export const GET = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const viewer = await optionalUser(c, request);
  const g = await getGroupDetail(c, viewer?.id ?? null, params.id);
  if (!g) throw new HttpError(404, "NOT_FOUND", "گروه پیدا نشد.");
  return json({ group: g });
});

/** فقط سازنده: `{status, finalFareToman?}` */
export const PATCH = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await updateGroupStatus(c, user, params.id, await readJson(request).catch(() => ({})));
  if (r.ok) return json({ group: r.value });
  throw groupError(r);
});
