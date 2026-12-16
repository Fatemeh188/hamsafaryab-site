import { getContainer } from "../../../../server/container";
import { json, requireUser, route } from "../../../../server/http";
import { unwrap } from "../../../../server/admin/http";
import { listVerificationQueue } from "../../../../server/admin/service";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json({ queue: unwrap(await listVerificationQueue(c, user)) });
});
