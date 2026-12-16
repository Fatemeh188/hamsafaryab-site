import { notFound, redirect } from "next/navigation";
import { ChatView } from "../../../components/chat/ChatView";
import { parseConversationId, readMessages } from "../../../server/chat/service";
import { getContainer } from "../../../server/container";
import { getCurrentAuth } from "../../../server/current-user";

export const metadata = { title: "گفتگو", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ cid: string }> }) {
  const { cid } = await params;
  const user = await getCurrentAuth();
  if (!user) redirect(`/auth?next=${encodeURIComponent(`/messages/${cid}`)}`);
  const p = parseConversationId(cid);
  if (!p) notFound();
  const r = await readMessages(await getContainer(), user, cid);
  if (!r.ok) notFound(); // غیرعضو ⇒ ۴۰۴ (وجود گفتگو فاش نمی‌شود)
  return <ChatView cid={cid} title={r.title} open={r.open} members={r.members} messages={r.messages} hasMore={r.hasMore} detailHref={p.kind === "ride" ? `/rides/${p.targetId}` : `/groups/${p.targetId}`} />;
}
