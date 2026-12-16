import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert, Badge, Card, CardTitle } from "../../components/ui/Card";
import { Icon } from "../../components/ui/Icon";
import { RideCardView } from "../../components/rides/RideCardView";
import { reqLabel, reqTone } from "../../components/rides/request-labels";
import { formatJalaliDateTime } from "../../lib/calendar";
import { toPersianDigits } from "../../lib/i18n/digits";
import { getContainer } from "../../server/container";
import { getCurrentUser } from "../../server/current-user";
import { getDashboard } from "../../server/dashboard/service";
import { PageBanner } from "../../components/layout/PageBanner";
import { EmptyState } from "../../components/ui/EmptyState";
import { getCurrentRole } from "../../server/current-role";

export const metadata = { title: "داشبورد", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await getCurrentUser();
  const role = await getCurrentRole();
  if (!me) redirect(`/auth?next=${encodeURIComponent("/dashboard")}`);
  if (!me.onboardingComplete) redirect("/onboarding?next=/dashboard");

  let d;
  try {
    d = await getDashboard(await getContainer(), me.id);
  } catch {
    return (
      <div className="page-wide">
        <Alert tone="danger">بارگذاری داشبورد ممکن نشد. چند لحظه بعد دوباره تلاش کنید.</Alert>
      </div>
    );
  }
  const n = (v: number) => toPersianDigits(v);
  const driverStats = [
    { label: "سفر پیش‌رو (راننده)", value: d.stats.upcomingAsDriver },
    { label: "درخواست بی‌پاسخ", value: d.stats.pendingReceived },
  ];
  const passengerStats = [
    { label: "سفر پیش‌رو (مسافر)", value: d.stats.upcomingAsPassenger },
    { label: "ذخیره‌شده‌ها", value: d.stats.saved },
  ];
  // نقش فعال، آمار و بخش‌های خودش را اول می‌آورد؛ بخش‌های نقش دیگر حذف نمی‌شوند و پایین‌تر می‌مانند
  const stats = role === "driver" ? [...driverStats, ...passengerStats] : [...passengerStats, ...driverStats];
  const empty = d.driverRides.length + d.trips.length + d.myRequests.length + d.saved.length + d.receivedRequests.length === 0;

  return (
    <div className="page-wide">
      <PageBanner title={`سلام ${me.displayName ?? ""}`} subtitle={role === "driver" ? "نقش فعال: راننده — سفرها و درخواست‌های دریافتی شما" : "نقش فعال: مسافر — سفرها و درخواست‌های شما"} art="travel">
        {role === "driver" ? (
          <>
            <Link href="/rides/new" className="btn btn-accent"><Icon name="plus" />ثبت سفر</Link>
            <Link href="/rides/mine" className="btn btn-secondary"><Icon name="car" />سفرهای من</Link>
          </>
        ) : (
          <>
            <Link href="/search" className="btn btn-accent"><Icon name="search" />جستجوی سفر</Link>
            <Link href="/requests" className="btn btn-secondary"><Icon name="send" />درخواست‌های من</Link>
          </>
        )}
      </PageBanner>

      {me.verification.state !== "approved" ? (
        <Alert tone="warning">
          {me.verification.state === "pending" ? "مدارک شما در انتظار بررسی است." : "برای ثبت سفر یا درخواست صندلی باید هویت دانشجویی تأیید شود."}{" "}
          <Link href="/verification">وضعیت تأیید</Link>
        </Alert>
      ) : null}

      <section aria-label="آمار" className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
        {stats.map((s) => (
          <div key={s.label} className="stat">
            <span className="stat-value">{n(s.value)}</span>
            <span className="stat-label">{s.label}</span>
          </div>
        ))}
      </section>

      {empty ? (
        <EmptyState art="travel" title="هنوز فعالیتی ندارید" text="اولین سفر خود را جستجو کنید یا اگر خودرو دارید، سفر ثبت کنید." />
      ) : null}

      {role === "driver" ? (
        <>
      {/* بخش راننده */}
      <section aria-label="به‌عنوان راننده" className="stack">
      {d.receivedRequests.length > 0 ? (
        <Card>
          <CardTitle icon="users">درخواست‌های دریافتی</CardTitle>
          <div className="stack">
            {d.receivedRequests.map((r) => (
              <div key={r.id} className="list-card">
                <Link href={`/rides/${r.rideId}`} className="route-line">{r.route}</Link>
                <span className="muted">{r.passengerFirstName}، {n(r.seats)} صندلی</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {d.driverRides.length > 0 ? (
        <Card>
          <CardTitle icon="car">سفرهای پیش‌روی من به‌عنوان راننده</CardTitle>
          <div className="stack">
            {d.driverRides.map((r) => (
              <div key={r.id} className="list-card">
                <div className="stack" style={{ gap: 2 }}>
                  <Link href={`/rides/${r.id}`} className="route-line">{r.originLabel} <span aria-hidden="true">←</span> {r.destLabel}</Link>
                  <span className="muted">{formatJalaliDateTime(new Date(r.departureAt))}</span>
                </div>
                <Badge tone="neutral" icon={false}>{n(r.seatsAvailable)} از {n(r.seatsTotal)} صندلی خالی</Badge>
              </div>
            ))}
            <Link href="/rides/mine">همه‌ی سفرهای من</Link>
          </div>
        </Card>
      ) : null}

      </section>
      {/* بخش مسافر */}
      <section aria-label="به‌عنوان مسافر" className="stack">
      {d.trips.length > 0 ? (
        <section className="stack" aria-label="سفرهای تأییدشده">
          <h2 style={{ fontSize: "1.3rem" }}>سفرهای تأییدشده‌ی من</h2>
          {d.trips.map((t) => <RideCardView key={t.requestId} ride={t.ride} />)}
        </section>
      ) : null}

      {d.myRequests.length > 0 ? (
        <Card>
          <CardTitle icon="send">آخرین درخواست‌های من</CardTitle>
          <div className="stack">
            {d.myRequests.map((r) => (
              <div key={r.id} className="list-card">
                <Link href={`/rides/${r.rideId}`} className="route-line">{r.route}</Link>
                <Badge tone={reqTone(r.status)}>{reqLabel(r.status)}</Badge>
              </div>
            ))}
            <Link href="/requests">همه‌ی درخواست‌ها</Link>
          </div>
        </Card>
      ) : null}

      {d.saved.length > 0 ? (
        <section className="stack" aria-label="ذخیره‌شده‌ها">
          <h2 style={{ fontSize: "1.3rem" }}>سفرهای ذخیره‌شده</h2>
          {d.saved.map((r) => <RideCardView key={r.id} ride={r} />)}
        </section>
      ) : null}

      </section>
        </>
      ) : (
        <>
      {/* بخش مسافر */}
      <section aria-label="به‌عنوان مسافر" className="stack">
      {d.trips.length > 0 ? (
        <section className="stack" aria-label="سفرهای تأییدشده">
          <h2 style={{ fontSize: "1.3rem" }}>سفرهای تأییدشده‌ی من</h2>
          {d.trips.map((t) => <RideCardView key={t.requestId} ride={t.ride} />)}
        </section>
      ) : null}

      {d.myRequests.length > 0 ? (
        <Card>
          <CardTitle icon="send">آخرین درخواست‌های من</CardTitle>
          <div className="stack">
            {d.myRequests.map((r) => (
              <div key={r.id} className="list-card">
                <Link href={`/rides/${r.rideId}`} className="route-line">{r.route}</Link>
                <Badge tone={reqTone(r.status)}>{reqLabel(r.status)}</Badge>
              </div>
            ))}
            <Link href="/requests">همه‌ی درخواست‌ها</Link>
          </div>
        </Card>
      ) : null}

      {d.saved.length > 0 ? (
        <section className="stack" aria-label="ذخیره‌شده‌ها">
          <h2 style={{ fontSize: "1.3rem" }}>سفرهای ذخیره‌شده</h2>
          {d.saved.map((r) => <RideCardView key={r.id} ride={r} />)}
        </section>
      ) : null}

      </section>
      {/* بخش راننده */}
      <section aria-label="به‌عنوان راننده" className="stack">
      {d.receivedRequests.length > 0 ? (
        <Card>
          <CardTitle icon="users">درخواست‌های دریافتی</CardTitle>
          <div className="stack">
            {d.receivedRequests.map((r) => (
              <div key={r.id} className="list-card">
                <Link href={`/rides/${r.rideId}`} className="route-line">{r.route}</Link>
                <span className="muted">{r.passengerFirstName}، {n(r.seats)} صندلی</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {d.driverRides.length > 0 ? (
        <Card>
          <CardTitle icon="car">سفرهای پیش‌روی من به‌عنوان راننده</CardTitle>
          <div className="stack">
            {d.driverRides.map((r) => (
              <div key={r.id} className="list-card">
                <div className="stack" style={{ gap: 2 }}>
                  <Link href={`/rides/${r.id}`} className="route-line">{r.originLabel} <span aria-hidden="true">←</span> {r.destLabel}</Link>
                  <span className="muted">{formatJalaliDateTime(new Date(r.departureAt))}</span>
                </div>
                <Badge tone="neutral" icon={false}>{n(r.seatsAvailable)} از {n(r.seatsTotal)} صندلی خالی</Badge>
              </div>
            ))}
            <Link href="/rides/mine">همه‌ی سفرهای من</Link>
          </div>
        </Card>
      ) : null}

      </section>
        </>
      )}

      <Card>
        <div className="list-card">
          <CardTitle icon="bell">اعلان‌ها</CardTitle>
          <Link href="/notifications">{d.notifications.unread > 0 ? `${n(d.notifications.unread)} خوانده‌نشده` : "همه"}</Link>
        </div>
        {d.notifications.items.length === 0 ? <p className="muted">اعلانی ندارید.</p> : (
          <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
            {d.notifications.items.map((x) => (
              <li key={x.id}>{x.href ? <Link href={x.href}>{x.text}</Link> : x.text}</li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
