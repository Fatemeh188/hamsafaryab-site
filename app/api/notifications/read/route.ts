import { getContainer } from "../../../../server/container";
import { HttpError, json, readJson, requireUser, route } from "../../../../server/http";
import { markRead } from "../../../../server/notifications/service";

export const dynamic = "force-dynamic";

/** بدنه: { ids: "all" } یا { ids: [uuid…] } — فقط اعلان‌های خود کاربر */
export const POST = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const body = (await readJson(request)) as { ids?: unknown } | null;
  const r = await markRead(c, user.id, body?.ids);
  if (!r.ok) throw new HttpError(400, "VALIDATION", "شناسه‌ی اعلان‌ها نامعتبر است.");
  return json({ marked: r.marked });
});
