import { getContainer } from "../../../server/container";
import { getHistory } from "../../../server/dashboard/service";
import { json, requireUser, route } from "../../../server/http";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json(await getHistory(c, user.id));
});
