import Link from "next/link";
import { redirect } from "next/navigation";
import { RideWizard } from "../../../components/rides/RideWizard";
import { Alert } from "../../../components/ui/Card";
import { getContainer } from "../../../server/container";
import { getCurrentUser } from "../../../server/current-user";
import { listVehicles } from "../../../server/vehicles/service";

export const metadata = { title: "ثبت سفر", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await getCurrentUser();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/rides/new")}`);
  if (!me.onboardingComplete) redirect(`/onboarding?next=${encodeURIComponent("/rides/new")}`);

  if (me.verification.state !== "approved") {
    return (
      <div className="page-center">
        <div className="card page-card">
          <Alert tone="warning">برای ثبت سفر باید دانشجو بودن شما تأیید شده باشد.</Alert>
          <Link href="/verification?next=/rides/new" className="btn">
            {me.verification.state === "pending" ? "مشاهده‌ی وضعیت بررسی" : "ارسال مدارک"}
          </Link>
        </div>
      </div>
    );
  }

  const c = await getContainer();
  const vehicles = await listVehicles(c, me.id);
  if (vehicles.length === 0) redirect(`/vehicles?next=${encodeURIComponent("/rides/new")}`);
  const unis = await c.store.listUniversities(undefined, 200);
  return <RideWizard vehicles={vehicles} placeSuggestions={unis.map((u) => u.nameFa)} gender={me.profile?.gender ?? null} />;
}
