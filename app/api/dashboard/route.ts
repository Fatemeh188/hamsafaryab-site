import { getContainer } from "../../../server/container";
import { getDashboard } from "../../../server/dashboard/service";
import { json, requireUser, route } from "../../../server/http";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json(await getDashboard(c, user.id));
});
