import { redirect } from "next/navigation";
import { VehiclesManager } from "../../components/rides/VehiclesManager";
import { safeNextPath } from "../../lib/validation";
import { getContainer } from "../../server/container";
import { getCurrentUser } from "../../server/current-user";
import { listVehicles } from "../../server/vehicles/service";

export const metadata = { title: "خودروهای من", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const me = await getCurrentUser();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/vehicles")}`);
  const next = sp.next ? safeNextPath(sp.next, "") || null : null;
  const items = await listVehicles(await getContainer(), me.id);
  return <VehiclesManager initial={items} next={next} />;
}
