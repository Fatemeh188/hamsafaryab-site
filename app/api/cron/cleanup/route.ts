import { timingSafeEqual } from "node:crypto";
import { getContainer } from "../../../../server/container";
import { HttpError, json, route } from "../../../../server/http";
import { runCleanup } from "../../../../server/maintenance";

export const dynamic = "force-dynamic";

/** کرون روزانه‌ی Vercel (هدر Authorization: Bearer $CRON_SECRET را خودش می‌فرستد) */
export const GET = route(getContainer, async ({ c, request }) => {
  const secret = c.env.cronSecret;
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret ?? ""}`;
  const ok = !!secret && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) throw new HttpError(401, "UNAUTHORIZED", "مجاز نیست");
  return json({ ok: true, deleted: await runCleanup(c) });
});
