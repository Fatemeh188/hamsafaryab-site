import { redirect } from "next/navigation";
import { OnboardingForm } from "../../components/auth/OnboardingForm";
import { safeNextPath } from "../../lib/validation";
import { getContainer } from "../../server/container";
import { getCurrentUser } from "../../server/current-user";

export const metadata = { title: "تکمیل اطلاعات", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, "/dashboard");
  const me = await getCurrentUser();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/onboarding")}`);
  const c = await getContainer();
  const unis = await c.store.listUniversities(undefined, 200);
  return (
    <OnboardingForm
      universities={unis.map((u) => ({ id: u.id, name: u.nameFa }))}
      initial={{ displayName: me.displayName ?? "", universityId: me.profile?.universityId ?? "", fieldOfStudy: me.profile?.fieldOfStudy ?? "", gender: me.profile?.gender ?? "" }}
      nationalIdMasked={me.profile?.nationalIdMasked ?? null}
      studentNumberMasked={me.profile?.studentNumberMasked ?? null}
      next={next}
    />
  );
}
