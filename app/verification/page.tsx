import { redirect } from "next/navigation";
import { VerificationForm } from "../../components/auth/VerificationForm";
import { safeNextPath } from "../../lib/validation";
import { getCurrentUser } from "../../server/current-user";

export const metadata = { title: "تأیید دانشجو", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, "/dashboard");
  const me = await getCurrentUser();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/verification")}`);
  if (!me.onboardingComplete) redirect(`/onboarding?next=${encodeURIComponent(next)}`);
  return <VerificationForm state={me.verification.state} reason={me.verification.reason} next={next} />;
}
