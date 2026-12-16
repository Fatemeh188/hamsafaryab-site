import { getContainer } from "../../../server/container";
import { json, requireUser, route } from "../../../server/http";
import { listMyRequests } from "../../../server/requests/service";

export const dynamic = "force-dynamic";

/** درخواست‌های خودِ مسافر */
export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json({ requests: await listMyRequests(c, user.id) });
});
