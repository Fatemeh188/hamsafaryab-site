import { redirect } from "next/navigation";
import { NotificationList } from "../../components/dashboard/NotificationList";
import { getContainer } from "../../server/container";
import { getCurrentAuth } from "../../server/current-user";
import { listMyNotifications } from "../../server/notifications/service";

export const metadata = { title: "اعلان‌ها", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await getCurrentAuth();
  if (!user) redirect(`/auth?next=${encodeURIComponent("/notifications")}`);
  const { notifications } = await listMyNotifications(await getContainer(), user.id, 50);
  return <NotificationList items={notifications} />;
}
