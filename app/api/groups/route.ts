import { getContainer } from "../../../server/container";
import { HttpError, json, optionalUser, readJson, requireUser, route } from "../../../server/http";
import { createGroup, listMyGroups, listOpenGroups } from "../../../server/groups/service";
import { groupError } from "../../../server/groups/http";

export const dynamic = "force-dynamic";

/** عمومی: گروه‌های باز. `?mine=1`: گروه‌های من (نیازمند ورود) */
export const GET = route(getContainer, async ({ c, request }) => {
  const u = new URL(request.url);
  if (u.searchParams.get("mine") === "1") {
    const user = await requireUser(c, request);
    return json({ groups: await listMyGroups(c, user.id) });
  }
  const viewer = await optionalUser(c, request);
  return json({ groups: await listOpenGroups(c, viewer, { origin: u.searchParams.get("origin") ?? undefined, dest: u.searchParams.get("dest") ?? undefined }) });
});

export const POST = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const r = await createGroup(c, user, await readJson(request).catch(() => ({})));
  if (r.ok) return json({ group: r.value }, { status: 201 });
  throw groupError(r) ?? new HttpError(500, "INTERNAL", "خطای داخلی رخ داد.");
});
