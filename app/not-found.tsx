import Link from "next/link";
import { Icon } from "../components/ui/Icon";

export const metadata = { title: "صفحه پیدا نشد" };

export default function NotFound() {
  return (
    <div className="page-center">
      <div className="card page-card">
        <div className="empty-icon">
          <Icon name="search" />
        </div>
        <h1 style={{ fontSize: "1.6rem" }}>صفحه‌ای که دنبالش بودید پیدا نشد</h1>
        <p className="muted">ممکن است آدرس اشتباه باشد یا صفحه جابه‌جا شده باشد.</p>
        <Link href="/" className="btn">
          بازگشت به صفحه اصلی
        </Link>
      </div>
    </div>
  );
}
