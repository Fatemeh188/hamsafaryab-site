import { getContainer } from "../../../../server/container";
import { json, requireUser, route } from "../../../../server/http";
import { unwrap } from "../../../../server/admin/http";
import { listAuditLogs } from "../../../../server/admin/service";

export const dynamic = "force-dynamic";

/** فقط ادمین */
export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json({ logs: unwrap(await listAuditLogs(c, user)) });
});
