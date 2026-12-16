import { getContainer } from "../../../server/container";
import { json, route } from "../../../server/http";

export const dynamic = "force-dynamic";

/** فهرست عمومی دانشگاه‌ها (برای فرم ثبت‌نام) */
export const GET = route(getContainer, async ({ c, request }) => {
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 60) || undefined;
  const items = await c.store.listUniversities(q, 100);
  return json({ universities: items.map((u) => ({ id: u.id, name: u.nameFa, city: u.city })) });
});
