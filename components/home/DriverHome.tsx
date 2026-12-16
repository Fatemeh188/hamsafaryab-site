import Link from "next/link";
import { Icon } from "../ui/Icon";

/** صفحه‌ی اصلی در نقش «راننده»: میان‌بُر به کارهای رانندگی؛ اگر خودرو ندارد اول «ثبت خودرو» */
export function DriverHome({ vehicleCount, firstName }: { vehicleCount: number; firstName: string | null }) {
  return (
    <section className="section" aria-label="کارهای راننده">
      <div className="card stack driver-home">
        <h2 style={{ fontSize: "1.3rem" }}>{firstName ? `${firstName}، ` : ""}پنل راننده</h2>
        {vehicleCount === 0 ? <p className="muted">برای ثبت سفر، اول باید یک خودرو ثبت کنید.</p> : null}
        <div className="driver-home-actions">
          {vehicleCount === 0 ? (
            <Link href="/vehicles" className="btn btn-accent"><Icon name="car" />ثبت خودرو</Link>
          ) : (
            <>
              <Link href="/rides/new" className="btn btn-accent"><Icon name="plus" />ثبت سفر جدید</Link>
              <Link href="/vehicles" className="btn btn-secondary"><Icon name="car" />خودروهای من</Link>
            </>
          )}
          <Link href="/rides/mine" className="btn btn-secondary"><Icon name="calendar" />سفرهای من</Link>
        </div>
      </div>
    </section>
  );
}
