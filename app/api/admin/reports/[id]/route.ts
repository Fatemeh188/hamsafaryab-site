import { getContainer } from "../../../../../server/container";
import { json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { unwrap } from "../../../../../server/admin/http";
import { decideReport } from "../../../../../server/admin/service";

export const dynamic = "force-dynamic";

/** `{status: in_review|resolved|dismissed, notes}` */
export const PATCH = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  return json({ report: unwrap(await decideReport(c, user, params.id, await readJson(request).catch(() => ({})))) });
});
