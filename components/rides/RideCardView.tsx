import Link from "next/link";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Card";
import { CarIllustration } from "../ui/CarIllustration";
import { formatJalaliDateTime } from "../../lib/calendar";
import { formatToman } from "../../lib/i18n/format";
import { toPersianDigits } from "../../lib/i18n/digits";
import { SCOPE_LABELS } from "../../lib/geo/cities";
import { CATEGORY_LABELS } from "./labels";
import type { RideCard } from "../../server/rides/public";

export function RideCardView({ ride }: { ride: RideCard }) {
  return (
    <Link href={`/rides/${ride.id}`} className="card ride-card" data-scope={ride.scope} aria-label={`سفر از ${ride.originLabel} به ${ride.destLabel}`}>
      <div className="ride-card-top">
        <div className="ride-card-main">
          <div className="list-card">
            <div className="route-line route-visual">
              <span className="route-dot" aria-hidden="true" />
              <span>{ride.originLabel}</span>
              <span className="route-path" aria-hidden="true" />
              <span className="route-dot end" aria-hidden="true" />
              <span>{ride.destLabel}</span>
            </div>
            <span className="price">{formatToman(ride.fareToman)}</span>
          </div>
          <div className="muted">{formatJalaliDateTime(new Date(ride.departureAt))}</div>
          <div className="row">
            <Badge tone={ride.seatsAvailable <= 1 ? "warning" : "success"}>{toPersianDigits(ride.seatsAvailable)} صندلی خالی</Badge>
            {ride.scope !== "unknown" ? <Badge tone="info" icon={false}>{SCOPE_LABELS[ride.scope]}</Badge> : null}
            {ride.womenOnly ? <Badge tone="info" icon={false}>ویژه بانوان</Badge> : null}
            {ride.economy ? <Badge tone="success" icon={false}>اقتصادی</Badge> : null}
            {ride.vehicle ? <Badge tone="neutral" icon={false}>{CATEGORY_LABELS[ride.vehicle.category]}</Badge> : null}
            <span className="driver-line muted">
              <Avatar name={ride.driverFirstName} size="sm" />
              <span>راننده: {ride.driverFirstName}{ride.vehicle ? `، ${ride.vehicle.makeModel}` : ""}</span>
            </span>
          </div>
        </div>
        {ride.vehicle ? (
          <div className="ride-card-car">
            <CarIllustration color={ride.vehicle.color} category={ride.vehicle.category} size={150} />
          </div>
        ) : null}
      </div>
    </Link>
  );
}
