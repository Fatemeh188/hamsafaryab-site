import { redirect } from "next/navigation";
import { ConversationList } from "../../components/chat/ConversationList";
import { Alert } from "../../components/ui/Card";
import { listConversations } from "../../server/chat/service";
import { getContainer } from "../../server/container";
import { getCurrentAuth } from "../../server/current-user";

export const metadata = { title: "پیام‌ها", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await getCurrentAuth();
  if (!user) redirect(`/auth?next=${encodeURIComponent("/messages")}`);
  let items: Awaited<ReturnType<typeof listConversations>>;
  try {
    items = await listConversations(await getContainer(), user.id);
  } catch {
    return <div className="page-wide"><Alert tone="danger">بارگذاری گفتگوها ممکن نشد. دوباره تلاش کنید.</Alert></div>;
  }
  return <ConversationList items={items} />;
}
