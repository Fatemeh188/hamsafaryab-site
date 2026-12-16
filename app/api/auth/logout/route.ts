import { getContainer } from "../../../../server/container";
import { json, route } from "../../../../server/http";
import { buildClearCookie, getSessionToken } from "../../../../server/http/security";
import { revokeByToken } from "../../../../server/auth/session";

export const dynamic = "force-dynamic";

export const POST = route(getContainer, async ({ c, request }) => {
  await revokeByToken(c, getSessionToken(request, c.env.appEnv));
  return json({ ok: true }, { cookies: [buildClearCookie(c.env.appEnv)] });
});
