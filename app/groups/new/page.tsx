import { redirect } from "next/navigation";
import { GroupForm } from "../../../components/groups/GroupForm";
import { getCurrentUser } from "../../../server/current-user";

export const metadata = { title: "ساخت گروه تاکسی", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await getCurrentUser();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/groups/new")}`);
  if (!me.onboardingComplete) redirect("/onboarding?next=/groups/new");
  if (me.verification.state !== "approved") redirect("/verification?next=/groups/new");
  return <GroupForm placeSuggestions={me.profile?.universityName ? [me.profile.universityName] : []} />;
}
