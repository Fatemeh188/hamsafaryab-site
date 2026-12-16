import { getContainer } from "../../../server/container";
import { json, requireUser, route } from "../../../server/http";
import { listMyNotifications } from "../../../server/notifications/service";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json(await listMyNotifications(c, user.id, 50));
});
