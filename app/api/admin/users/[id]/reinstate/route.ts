import { getContainer } from "../../../../../../server/container";
import { json, readJson, requireUser, routeWithParams } from "../../../../../../server/http";
import { unwrap } from "../../../../../../server/admin/http";
import { reinstateUser } from "../../../../../../server/admin/service";

export const dynamic = "force-dynamic";

/** فقط ادمین: `{reason}` */
export const POST = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  unwrap(await reinstateUser(c, user, params.id, await readJson(request).catch(() => ({}))));
  return json({ ok: true });
});
