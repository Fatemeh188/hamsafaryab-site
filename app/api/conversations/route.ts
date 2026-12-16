import { getContainer } from "../../../server/container";
import { json, requireUser, route } from "../../../server/http";
import { listConversations } from "../../../server/chat/service";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  return json({ conversations: await listConversations(c, user.id) });
});
