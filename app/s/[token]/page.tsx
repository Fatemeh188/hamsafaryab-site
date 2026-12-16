import { notFound } from "next/navigation";
import { Alert, Badge } from "../../../components/ui/Card";
import { CATEGORY_LABELS } from "../../../components/rides/labels";
import { formatJalaliDateTime } from "../../../lib/calendar";
import { toPersianDigits } from "../../../lib/i18n/digits";
import { EMERGENCY_NUMBERS } from "../../../lib/share";
import { getContainer } from "../../../server/container";
import { getSharedRide, type SharedPhase } from "../../../server/shares/service";
import { RouteMap } from "../../../components/map/RouteMap";

export const dynamic = "force-dynamic";
// آدرس حاوی توکن است: ایندکس نشود و در Referer به سایت دیگر درز نکند
export const metadata = { title: "اشتراک سفر", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

const PHASE: Record<SharedPhase, { label: string; tone: "info" | "success" | "danger" | "neutral" }> = {
  upcoming: { label: "هنوز حرکت نکرده", tone: "info" },
  departed: { label: "زمان حرکت گذشته", tone: "success" },
  completed: { label: "پایان‌یافته", tone: "neutral" },
  cancelled: { label: "لغو شده", tone: "danger" },
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = await getSharedRide(await getContainer(), token);
  if (!v) notFound();
  const phase = PHASE[v.phase];
  const who = v.sharedBy.role === "driver" ? `${v.sharedBy.firstName} (راننده) این سفر را با شما به اشتراک گذاشته است.` : `${v.sharedBy.firstName} در این سفر همسفر است و آن را با شما به اشتراک گذاشته است.`;

  return (
    <div className="page-wide">
      <header className="stack" style={{ gap: 6 }}>
        <h1 className="route-line" style={{ fontSize: "1.6rem" }}>
          {v.originLabel} <span aria-hidden="true">←</span> {v.destLabel}
        </h1>
        <p>{who}</p>
        <div className="row">
          <Badge tone={phase.tone}>{phase.label}</Badge>
          <span className="muted">{formatJalaliDateTime(new Date(v.departureAt))}</span>
        </div>
      </header>

      {v.phase === "cancelled" ? <Alert tone="danger">این سفر لغو شده است.</Alert> : null}
      <Alert tone="info">این صفحه فقط مشخصات برنامه‌ریزی‌شده‌ی سفر را نشان می‌دهد؛ موقعیت زنده ندارد و نمی‌گوید همسفر الان کجاست.</Alert>

      <RouteMap originLabel={v.originLabel} destLabel={v.destLabel} config={{ mode: "schematic", webKey: null }} interactive={false} />

      <section className="card stack" aria-label="مشخصات سفر">
        <dl className="preview-list">
          <div><dt>راننده</dt><dd>{v.driverFirstName}</dd></div>
          {v.vehicle ? <div><dt>خودرو</dt><dd>{v.vehicle.makeModel}، {v.vehicle.color} ({CATEGORY_LABELS[v.vehicle.category]})</dd></div> : null}
          {v.vehicle ? <div><dt>پلاک</dt><dd dir="ltr">••• - {toPersianDigits(v.vehicle.plateLast2)}</dd></div> : null}
          {v.pickupArea ? <div><dt>محدوده‌ی سوار شدن</dt><dd>{v.pickupArea}</dd></div> : null}
          <div><dt>اعتبار این پیوند تا</dt><dd>{formatJalaliDateTime(new Date(v.expiresAt))}</dd></div>
        </dl>
      </section>

      <section className="card stack" aria-label="در صورت نگرانی">
        <strong>اگر نگران هستید و نمی‌توانید با همسفر تماس بگیرید</strong>
        <p className="muted">ابتدا با خود او تماس بگیرید. در خطر فوری با شماره‌های اضطراری تماس بگیرید؛ همسفریاب خدمات اضطراری ندارد.</p>
        <div className="row">
          {EMERGENCY_NUMBERS.map((n) => (
            <a key={n.number} className="btn btn-secondary" href={`tel:${n.number}`} dir="ltr">
              {toPersianDigits(n.number)} — {n.label}
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
