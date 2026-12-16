import { getContainer } from "../../../server/container";
import { HttpError, json, route } from "../../../server/http";

export const dynamic = "force-dynamic";

/** ذخیره‌ی انتخاب پوسته‌ی سایت (روشن/تاریک) در یک کوکی ساده؛ داده‌ی شخصی نیست و فقط ظاهر را تعیین می‌کند */
export const POST = route(getContainer, async ({ c, request }) => {
  let theme: unknown;
  try {
    theme = ((await request.json()) as { theme?: unknown } | null)?.theme;
  } catch {
    theme = undefined;
  }
  if (theme !== "light" && theme !== "dark") throw new HttpError(400, "VALIDATION", "پوسته نامعتبر است");
  const secure = c.env.appEnv === "local" ? "" : "; Secure";
  return json({ ok: true }, { cookies: [`hs_theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`] });
});
