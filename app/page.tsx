import { Icon, type IconName } from "../components/ui/Icon";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/Field";
import { JalaliDatePicker } from "../components/ui/JalaliDatePicker";
import Link from "next/link";
import { HomeReviews, StatsStrip } from "../components/home/HomeHighlights";
import { TimeRangeFields } from "../components/rides/TimeRangeFields";
import { SuggestedRoutes } from "../components/home/SuggestedRoutes";
import { getSuggestedRoutes } from "../server/home/suggested";
import { getCurrentAuth } from "../server/current-user";
import { getCurrentRole } from "../server/current-role";
import { PopularRoutes } from "../components/home/PopularRoutes";
import { DriverHome } from "../components/home/DriverHome";
import { listVehicles } from "../server/vehicles/service";
import { DriverCta } from "../components/home/DriverCta";
import { HowItWorks } from "../components/home/HowItWorks";
import { HeroScene } from "../components/illustrations/HeroScene";
import { getContainer } from "../server/container";
import { getHomeHighlights } from "../server/home/highlights";

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: "shield", title: "همسفر دانشجو", text: "ثبت‌نام با شماره موبایل و احراز دانشجویی" },
  { icon: "wallet", title: "اقتصادی", text: "هزینه‌ی سفر بین همسفران تقسیم می‌شود" },
  { icon: "users", title: "همسفر مطمئن", text: "نمایه‌ی راننده و نظرات همسفران" },
  { icon: "clock", title: "سریع و ساده", text: "جستجوی مسیر و درخواست در چند ثانیه" },
];


export const dynamic = "force-dynamic";

export default async function HomePage() {
  const c = await getContainer();
  const [highlights, viewer, role] = await Promise.all([getHomeHighlights(c), getCurrentAuth(), getCurrentRole()]);
  const driverFirst = viewer !== null && role === "driver";
  const vehicleCount = driverFirst ? (await listVehicles(c, viewer!.id)).length : 0;
  const suggested = await getSuggestedRoutes(c, viewer?.id ?? null);
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-inner">
          <p className="hero-badge">سفر مشترک دانشجویی</p>
          <h1 id="hero-title">همسفریاب</h1>
          <p className="hero-sub">ساده، مقرون‌به‌صرفه و کنار هم‌دانشگاهی‌ها!</p>
          <p className="hero-note">مسیر مشترکت را پیدا کن، هزینه‌ی سفر را تقسیم کن و با خیال راحت سفر کن.</p>
        </div>
        <HeroScene />
      </section>

      <div className="container">
        <form className="search-card" aria-label="جستجوی سفر" action="/search" method="get">
          <div className="search-grid">
            <TextField label="مبدأ" name="origin" icon="pin" placeholder="مثلاً: دانشگاه تهران" autoComplete="off" />
            <TextField label="مقصد" name="destination" icon="flag" placeholder="مثلاً: اصفهان" autoComplete="off" />
            <JalaliDatePicker label="تاریخ" name="date" minToday />
            <TimeRangeFields />
            <Button type="submit" size="lg">
              <Icon name="search" />
              جستجو
            </Button>
          </div>
        </form>

        {driverFirst ? <DriverHome vehicleCount={vehicleCount} firstName={null} /> : null}

        <section className="section" aria-label="نوع سفر">
          <div className="scope-cards">
            <Link href="/search?scope=intercity" className="card scope-card">
              <span className="scope-card-ico" aria-hidden="true"><Icon name="flag" /></span>
              <span>
                <strong>سفر بین‌شهری</strong>
                <span className="muted">مثلاً از دانشگاه سمنان به اصفهان</span>
              </span>
            </Link>
            <Link href="/search?scope=city" className="card scope-card">
              <span className="scope-card-ico" aria-hidden="true"><Icon name="pin" /></span>
              <span>
                <strong>سفر داخل‌شهری</strong>
                <span className="muted">مثلاً رفت‌وآمد روزانه تا دانشگاه</span>
              </span>
            </Link>
          </div>
        </section>

        {driverFirst ? <DriverCta /> : null}
        <HowItWorks />

        {suggested ? <SuggestedRoutes data={suggested} /> : null}
        <PopularRoutes />

        <section className="section" aria-label="مزیت‌ها">
          <div className="features">
            {FEATURES.map((f) => (
              <div key={f.title} className="card feature">
                <div className="feature-ico">
                  <Icon name={f.icon} />
                </div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        {highlights.stats ? <StatsStrip stats={highlights.stats} /> : null}

        {highlights.reviews.length > 0 ? <HomeReviews reviews={highlights.reviews} /> : null}

        {driverFirst ? null : <DriverCta />}
      </div>
    </>
  );
}
