import Link from "next/link";
import { Icon, type IconName } from "../ui/Icon";

/** صفحه‌ی جای‌نگهدار صادقانه برای مسیرهایی که در فازهای بعد ساخته می‌شوند */
export function ComingSoon({ title, icon, children }: { title: string; icon: IconName; children?: React.ReactNode }) {
  return (
    <div className="page-center">
      <div className="card page-card">
        <div className="empty-icon">
          <Icon name={icon} />
        </div>
        <h1 style={{ fontSize: "1.6rem" }}>{title}</h1>
        <p className="muted">{children ?? "این بخش به‌زودی راه‌اندازی می‌شود."}</p>
        <Link href="/" className="btn btn-secondary">
          بازگشت به صفحه اصلی
        </Link>
      </div>
    </div>
  );
}
