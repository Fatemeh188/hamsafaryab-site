import { getContainer } from "../../../../server/container";
import { json, requireUser, route } from "../../../../server/http";
import { buildClearCookie } from "../../../../server/http/security";
import { revokeAllForUser } from "../../../../server/auth/session";

export const dynamic = "force-dynamic";

export const POST = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  await revokeAllForUser(c, user.id);
  return json({ ok: true }, { cookies: [buildClearCookie(c.env.appEnv)] });
});
