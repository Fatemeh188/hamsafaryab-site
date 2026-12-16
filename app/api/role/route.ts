import { getContainer } from "../../../server/container";
import { HttpError, json, route } from "../../../server/http";

export const dynamic = "force-dynamic";

/** ذخیره‌ی نقش فعال رابط (مسافر/راننده) در یک کوکی ساده؛ فقط ظاهر منو را تعیین می‌کند و هیچ مجوزی نمی‌دهد */
export const POST = route(getContainer, async ({ c, request }) => {
  let role: unknown;
  try {
    role = ((await request.json()) as { role?: unknown } | null)?.role;
  } catch {
    role = undefined;
  }
  if (role !== "passenger" && role !== "driver") throw new HttpError(400, "VALIDATION", "نقش نامعتبر است");
  const secure = c.env.appEnv === "local" ? "" : "; Secure";
  return json({ ok: true }, { cookies: [`hs_role=${role}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`] });
});
