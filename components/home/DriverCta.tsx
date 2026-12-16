import Link from "next/link";
import { Icon } from "../ui/Icon";
import { DriverArt } from "../illustrations/StepArt";

/** بنر دعوت راننده‌ها به ثبت سفر؛ فقط توضیح ساده، بدون عدد و وعده */
export function DriverCta() {
  return (
    <section className="section" aria-labelledby="cta-title">
      <div className="driver-cta">
        <div className="driver-cta-text">
          <h2 id="cta-title">خودت هم سفر می‌روی؟</h2>
          <p>مسیرت را ثبت کن تا دانشجوهای هم‌مسیر درخواست بدهند و هزینه‌ی سفر بین همه تقسیم شود.</p>
          <div className="row" style={{ gap: 10 }}>
            <Link href="/rides/new" className="btn btn-accent">
              <Icon name="plus" />
              ثبت سفر
            </Link>
            <Link href="/vehicles" className="btn btn-secondary">
              <Icon name="car" />
              ثبت خودرو
            </Link>
            <Link href="/search" className="btn btn-secondary">
              <Icon name="search" />
              جستجوی سفر
            </Link>
          </div>
        </div>
        <DriverArt />
      </div>
    </section>
  );
}
