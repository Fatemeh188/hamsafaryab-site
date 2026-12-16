import { getContainer } from "../../../../../server/container";
import { HttpError, json, readJson, requireUser, routeWithParams } from "../../../../../server/http";
import { readMessages, sendMessage } from "../../../../../server/chat/service";

export const dynamic = "force-dynamic";
type P = { cid: string };

const num = (v: string | null): number | undefined => (v !== null && /^\d{1,15}$/.test(v) ? Number(v) : undefined);

/** غیرعضو ⇒ ۴۰۴. `after` برای polling، `before` برای صفحه‌ی قدیمی‌تر. ETag ضعیف: بدون تغییر ⇒ ۳۰۴ */
export const GET = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const u = new URL(request.url);
  const r = await readMessages(c, user, params.cid, { afterSeq: num(u.searchParams.get("after")), beforeSeq: num(u.searchParams.get("before")) });
  if (!r.ok) throw new HttpError(404, "NOT_FOUND", "گفتگو پیدا نشد.");
  const etag = `W/"${r.lastSeq}:${r.messages.length}:${r.open ? 1 : 0}"`;
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": "private, no-store" } });
  return json({ title: r.title, open: r.open, members: r.members, messages: r.messages, lastSeq: r.lastSeq, hasMore: r.hasMore }, { headers: { ETag: etag } });
});

export const POST = routeWithParams<P>(getContainer, async ({ c, request, params }) => {
  const user = await requireUser(c, request);
  const r = await sendMessage(c, user, params.cid, await readJson(request).catch(() => ({})));
  if (r.ok) return json({ message: r.message }, { status: 201 });
  switch (r.code) {
    case "VALIDATION":
      throw new HttpError(400, "VALIDATION", "پیام نامعتبر است.", { fields: r.fields });
    case "CLOSED":
      throw new HttpError(409, "CHAT_CLOSED", "این گفتگو بسته شده است.");
    case "RATE_LIMITED":
      throw new HttpError(429, "RATE_LIMITED", "پیام‌های زیادی فرستاده‌اید؛ کمی صبر کنید.", { retryAfterSec: 30 });
    case "ACCOUNT_INACTIVE":
      throw new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
    default:
      throw new HttpError(404, "NOT_FOUND", "گفتگو پیدا نشد.");
  }
});
