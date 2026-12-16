import { getContainer } from "../../../../../server/container";
import { HttpError, json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { markConversationRead } from "../../../../../server/chat/service";

export const dynamic = "force-dynamic";

export const POST = routeWithParams<{ cid: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const body = (await readJson(request).catch(() => ({}))) as { upToSeq?: unknown };
  if (!(await markConversationRead(c, user.id, params.cid, body?.upToSeq))) throw new HttpError(404, "NOT_FOUND", "گفتگو پیدا نشد.");
  return json({ ok: true });
});
