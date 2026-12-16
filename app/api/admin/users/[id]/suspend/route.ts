import { getContainer } from "../../../../../../server/container";
import { json, readJson, requireUser, routeWithParams } from "../../../../../../server/http";
import { unwrap } from "../../../../../../server/admin/http";
import { suspendUser } from "../../../../../../server/admin/service";

export const dynamic = "force-dynamic";

/** `{days, reason}` — ناظر ≤۷ روز؛ ادمین تا ۳۶۵ یا ۰ = دائمی */
export const POST = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  unwrap(await suspendUser(c, user, params.id, await readJson(request).catch(() => ({}))));
  return json({ ok: true });
});
