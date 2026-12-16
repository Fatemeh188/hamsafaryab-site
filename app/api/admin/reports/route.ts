import { getContainer } from "../../../../server/container";
import { json, requireUser, route } from "../../../../server/http";
import { unwrap } from "../../../../server/admin/http";
import { listReportsForStaff } from "../../../../server/admin/service";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const all = new URL(request.url).searchParams.get("status") === "all";
  return json({ reports: unwrap(await listReportsForStaff(c, user, all ? "all" : "open")) });
});
