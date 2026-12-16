import Link from "next/link";
import { SCOPE_LABELS, rideScope } from "../../../lib/geo/cities";
import { notFound } from "next/navigation";
import { ReviewPanel } from "../../../components/reviews/ReviewPanel";
import { ReportButton } from "../../../components/reviews/ReportButton";
import { SharePanel } from "../../../components/rides/SharePanel";
import { SosButton } from "../../../components/rides/SosButton";
import { countMyActiveShares } from "../../../server/shares/service";
import { RouteMap } from "../../../components/map/RouteMap";
import { mapConfigFromEnv, resolveRoutePoints } from "../../../server/map/provider";
import { SHARE_POLICY } from "../../../lib/share";
import { listReviewables } from "../../../server/reviews/service";
import { DriverPanel, PassengerPanel } from "../../../components/rides/RidePanels";
import { Avatar } from "../../../components/ui/Avatar";
import { Alert, Badge } from "../../../components/ui/Card";
import { CarIllustration } from "../../../components/ui/CarIllustration";
import { formatJalaliDateTime } from "../../../lib/calendar";
import { toPersianDigits } from "../../../lib/i18n/digits";
import { formatToman } from "../../../lib/i18n/format";
import { CATEGORY_LABELS } from "../../../components/rides/labels";
import { getContainer } from "../../../server/container";
import { getCurrentAuth } from "../../../server/current-user";
import { getRideDetail } from "../../../server/rides/public";
import { listRequestsForDriver } from "../../../server/requests/service";

export const dynamic = "force-dynamic";
export const metadata = { title: "جزئیات سفر" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getContainer();
  const viewer = await getCurrentAuth();
  const ride = await getRideDetail(c, id, viewer);
  if (!ride) notFound();
  const reviewable = viewer && ride.status === "completed" ? await listReviewables(c, viewer, ride.id) : null;
  const shareOpen = c.now().getTime() < new Date(ride.departureAt).getTime() + SHARE_POLICY.expiresAfterDepartureHours * 3_600_000;
  const onTrip = ride.status === "published" && shareOpen && viewer && (ride.viewer.isOwner || ride.viewer.isParticipant);
  const shareActive = onTrip ? await countMyActiveShares(c, viewer, ride.id) : 0;
  const mapCfg = mapConfigFromEnv(c.env);
  const points = mapCfg.mode !== "schematic" ? await resolveRoutePoints(c, ride.originLabel, ride.destLabel) : null; // فقط برچسب‌های عمومی مبدأ/مقصد
  const requests = ride.viewer.isOwner ? await listRequestsForDriver(c, viewer!.id, ride.id) : null;

  const scope = rideScope(ride.originLabel, ride.destLabel);
  return (
    <div className="page-wide">
      <header className="ride-hero">
        <div className="stack" style={{ gap: 4 }}>
          <h1 className="route-line" style={{ fontSize: "1.6rem" }}>
            {ride.originLabel} <span aria-hidden="true">←</span> {ride.destLabel}
          </h1>
          <div className="row">
            <span className="muted">{formatJalaliDateTime(new Date(ride.departureAt))}</span>
            {scope !== "unknown" ? <Badge tone="info" icon={false}>{SCOPE_LABELS[scope]}</Badge> : null}
            {ride.womenOnly ? <Badge tone="info" icon={false}>ویژه بانوان</Badge> : null}
            {ride.economy ? <Badge tone="success" icon={false}>اقتصادی</Badge> : null}
            {ride.status !== "published" ? <Badge tone="danger">{ride.status === "cancelled" ? "لغو شده" : "پایان یافته"}</Badge> : null}
          </div>
        </div>
        {ride.vehicle ? <CarIllustration color={ride.vehicle.color} category={ride.vehicle.category} size={190} /> : null}
      </header>

      {ride.status === "cancelled" ? <Alert tone="danger">این سفر لغو شده است{ride.cancelReason ? `: ${ride.cancelReason}` : "."}</Alert> : null}

      <RouteMap originLabel={ride.originLabel} destLabel={ride.destLabel} config={mapCfg} points={points} />

      <div className="detail-grid">
        <section className="card stack" aria-label="اطلاعات سفر">
          <dl className="preview-list">
            <div><dt>هزینه‌ی هر نفر</dt><dd>{formatToman(ride.fareToman)}</dd></div>
            <div><dt>صندلی خالی</dt><dd>{toPersianDigits(ride.seatsAvailable)} از {toPersianDigits(ride.seatsTotal)}</dd></div>
            <div><dt>راننده</dt><dd><span className="detail-driver"><Avatar name={ride.driver.firstName} size="sm" /><Link href={`/drivers/${ride.driver.id}`}>{ride.driver.firstName}</Link></span>{ride.driver.verified ? " (دانشجوی تأییدشده)" : ""}{ride.driver.rating.avg !== null ? ` — امتیاز ${toPersianDigits(ride.driver.rating.avg)} از ۵ (${toPersianDigits(ride.driver.rating.count)} نظر)` : ride.driver.rating.count > 0 ? ` — ${toPersianDigits(ride.driver.rating.count)} نظر` : ""}</dd></div>
            {ride.driver.university ? <div><dt>دانشگاه</dt><dd>{ride.driver.university}</dd></div> : null}
            {ride.vehicle ? <div><dt>خودرو</dt><dd>{ride.vehicle.makeModel}، {ride.vehicle.color} ({CATEGORY_LABELS[ride.vehicle.category]})</dd></div> : null}
            {ride.vehicle ? <div><dt>پلاک</dt><dd>••• - {toPersianDigits(ride.vehicle.plateLast2)}</dd></div> : null}
            {ride.pickupArea ? <div><dt>محدوده‌ی سوار شدن</dt><dd>{ride.pickupArea}</dd></div> : null}
            {ride.pickupDetails ? <div><dt>محل دقیق سوار شدن</dt><dd>{ride.pickupDetails}</dd></div> : null}
          </dl>
          {ride.notes ? <p>{ride.notes}</p> : null}
          {!ride.pickupDetails && !ride.viewer.isOwner ? <p className="muted">محل دقیق سوار شدن پس از تأیید درخواست شما نمایش داده می‌شود.</p> : null}
        </section>

        <aside className="stack">
          {onTrip ? <SharePanel rideId={ride.id} initialActive={shareActive} origin={ride.originLabel} dest={ride.destLabel} /> : null}
          {onTrip ? <div><SosButton /></div> : null}
          {reviewable ? <ReviewPanel data={reviewable} /> : null}
          {ride.status !== "cancelled" && (ride.viewer.isOwner || ride.viewer.request?.status === "accepted") ? <Link href={`/messages/r-${ride.id}`} className="btn">گفتگوی سفر</Link> : null}
          {ride.viewer.isOwner ? (
            <DriverPanel requests={requests ?? []} seatsAvailable={ride.seatsAvailable} />
          ) : (
            <PassengerPanel rideId={ride.id} maxSeats={ride.seatsAvailable} seatMap={ride.seatMap} viewer={ride.viewer} />
          )}
          {!ride.viewer.isOwner ? <ReportButton targetType="ride" targetId={ride.id} loggedIn={!!viewer} /> : null}
        </aside>
      </div>
    </div>
  );
}
