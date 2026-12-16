import Link from "next/link";
import { LogoMark } from "../ui/Logo";
import { InstallAppButton } from "../pwa/InstallAppButton";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="stack" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 10 }}>
            <LogoMark size={36} />
            <strong style={{ color: "var(--navy-900)", fontSize: "1.1rem" }}>همسفریاب</strong>
          </div>
          <p>پلتفرم هم‌سفری دانشجویی. همسفریاب فقط واسطه‌ی آشنایی است؛ ایمنی سفر را با دقت در انتخاب همسفر و اطلاع‌رسانی به نزدیکان تأمین کنید.</p>
          <div>
            <InstallAppButton />
          </div>
        </div>
        <nav aria-label="پیوندهای فوتر">
          <strong style={{ color: "var(--navy-900)" }}>دسترسی سریع</strong>
          <ul className="footer-links" style={{ marginBlockStart: 8 }}>
            <li><Link href="/search">جستجوی سفر</Link></li>
            <li><Link href="/rides/new">ثبت سفر</Link></li>
            <li><Link href="/auth">ورود / ثبت‌نام</Link></li>
          </ul>
        </nav>
        <nav aria-label="راهنما">
          <strong style={{ color: "var(--navy-900)" }}>راهنما</strong>
          <ul className="footer-links" style={{ marginBlockStart: 8 }}>
            <li><Link href="/about">درباره‌ی همسفریاب</Link></li>
            <li><Link href="/rules">قوانین و مقررات</Link></li>
            <li><Link href="/privacy">حریم خصوصی</Link></li>
            <li><Link href="/faq">سوالات متداول</Link></li>
            <li><Link href="/offline">وضعیت آفلاین</Link></li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
