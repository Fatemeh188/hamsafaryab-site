import { redirect } from "next/navigation";
import { AuthFlow } from "../../components/auth/AuthFlow";
import { safeNextPath } from "../../lib/validation";
import { getCurrentUser } from "../../server/current-user";

export const metadata = { title: "ورود / ثبت‌نام", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, "/dashboard");
  const me = await getCurrentUser();
  if (me) redirect(me.onboardingComplete ? next : `/onboarding?next=${encodeURIComponent(next)}`);
  return <AuthFlow next={next} />;
}
