import { redirect } from "next/navigation";
import { MyRides } from "../../../components/rides/MyRides";
import { getContainer } from "../../../server/container";
import { getCurrentUser } from "../../../server/current-user";
import { listMyRides } from "../../../server/rides/service";

export const metadata = { title: "سفرهای من", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const me = await getCurrentUser();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/rides/mine")}`);
  const c = await getContainer();
  const rides = await listMyRides(c, me.id);
  return <MyRides rides={rides} created={(await searchParams).created === "1"} nowIso={c.now().toISOString()} />;
}
