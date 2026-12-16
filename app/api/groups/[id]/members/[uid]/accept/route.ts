import { getContainer } from "../../../../../../../server/container";
import { json, requireUser, routeWithParams } from "../../../../../../../server/http";
import { decideMember } from "../../../../../../../server/groups/service";
import { groupError } from "../../../../../../../server/groups/http";

export const dynamic = "force-dynamic";

/** فقط سازنده؛ دیگران ۴۰۴ */
export const POST = routeWithParams<{ id: string; uid: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await decideMember(c, user, params.id, params.uid, "accept");
  if (r.ok) return json({ ok: true });
  throw groupError(r);
});
