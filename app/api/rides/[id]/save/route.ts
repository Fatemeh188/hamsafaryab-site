import { getContainer } from "../../../../../server/container";
import { HttpError, json, requireUser, routeWithParams } from "../../../../../server/http";
import { setSaved } from "../../../../../server/rides/public";

export const dynamic = "force-dynamic";
type P = { id: string };

async function handle(save: boolean, c: Parameters<typeof setSaved>[0], request: Request, id: string) {
  const user = await requireUser(c, request);
  const r = await setSaved(c, user, id, save);
  if (r === "NOT_FOUND") throw new HttpError(404, "NOT_FOUND", "سفر پیدا نشد.");
  if (r === "RATE_LIMITED") throw new HttpError(429, "RATE_LIMITED", "تعداد درخواست‌ها زیاد است.");
  return json({ saved: save });
}

export const POST = routeWithParams<P>(getContainer, ({ c, request, params }) => handle(true, c, request, params.id));
export const DELETE = routeWithParams<P>(getContainer, ({ c, request, params }) => handle(false, c, request, params.id));
