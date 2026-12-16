import { getContainer } from "../../../../../server/container";
import { json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { unwrap } from "../../../../../server/admin/http";
import { setReviewVisibility } from "../../../../../server/admin/service";

export const dynamic = "force-dynamic";

/** `{status: hidden|visible, reason}` */
export const PATCH = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  unwrap(await setReviewVisibility(c, user, params.id, await readJson(request).catch(() => ({}))));
  return json({ ok: true });
});
