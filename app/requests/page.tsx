import { redirect } from "next/navigation";
import { MyRequests } from "../../components/rides/MyRequests";
import { getContainer } from "../../server/container";
import { getCurrentUser } from "../../server/current-user";
import { listMyRequests } from "../../server/requests/service";

export const metadata = { title: "درخواست‌های من", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await getCurrentUser();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/requests")}`);
  return <MyRequests items={await listMyRequests(await getContainer(), me.id)} />;
}
