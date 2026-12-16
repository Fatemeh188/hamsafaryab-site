import { getContainer } from "../../../../../server/container";
import { HttpError, json, requireUser, routeWithParams } from "../../../../../server/http";
import { getDocumentUrlForReviewer } from "../../../../../server/users/verification";

export const dynamic = "force-dynamic";

/** URL امضاشده‌ی ۶۰ ثانیه‌ای؛ هر صدور ممیزی می‌شود */
export const GET = routeWithParams<{ id: string }>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await getDocumentUrlForReviewer(c, user, params.id);
  if (!r.ok) throw new HttpError(404, "NOT_FOUND", "پیدا نشد.");
  return json({ url: r.url });
});
