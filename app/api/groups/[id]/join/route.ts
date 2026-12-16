import { getContainer } from "../../../../../server/container";
import { json, requireUser, routeWithParams } from "../../../../../server/http";
import { joinGroup } from "../../../../../server/groups/service";
import { groupError } from "../../../../../server/groups/http";

export const dynamic = "force-dynamic";

export const POST = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await joinGroup(c, user, params.id);
  if (r.ok) return json({ ok: true }, { status: 202 });
  throw groupError(r);
});
