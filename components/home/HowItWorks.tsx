import { toPersianDigits } from "../../lib/i18n";
import { ChatArt, RequestArt, SearchArt, TravelArt } from "../illustrations/StepArt";

const STEPS = [
  { title: "جستجو کن", text: "مبدأ، مقصد و تاریخ را وارد کن", Art: SearchArt },
  { title: "درخواست بده", text: "سفر مناسب را انتخاب و درخواست بفرست", Art: RequestArt },
  { title: "هماهنگ کن", text: "پس از تأیید راننده، جزئیات را هماهنگ کن", Art: ChatArt },
  { title: "سفر کن", text: "هزینه را تقسیم کن و راحت سفر کن", Art: TravelArt },
] as const;

/** «چطور کار می‌کند؟» با تصویرسازی؛ ترتیب و متن‌ها همان قبلی است */
export function HowItWorks() {
  return (
    <section className="section" aria-labelledby="how-title">
      <div className="section-head">
        <div>
          <h2 id="how-title">چطور کار می‌کند؟</h2>
          <p className="section-sub">در چهار قدم ساده، همسفرت را پیدا کن</p>
        </div>
      </div>
      <ol className="how-grid">
        {STEPS.map((s, i) => (
          <li key={s.title} className="card how-card">
            <span className="how-n" aria-hidden="true">{toPersianDigits(i + 1)}</span>
            <s.Art />
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
