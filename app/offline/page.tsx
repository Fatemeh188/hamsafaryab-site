import { Icon } from "../../components/ui/Icon";

export const metadata = { title: "آفلاین", robots: { index: false } };

/** صفحه‌ی ایستای آفلاین؛ Service Worker هنگام قطع اینترنت آن را نشان می‌دهد. هیچ داده‌ی کاربری ندارد. */
export default function OfflinePage() {
  return (
    <div className="page-center">
      <div className="card page-card">
        <div className="empty-icon">
          <Icon name="wifi-off" />
        </div>
        <h1 style={{ fontSize: "1.6rem" }}>اینترنت شما قطع است</h1>
        <p className="muted">اتصال خود را بررسی کنید و دوباره تلاش کنید. اطلاعات سفرها و پیام‌ها برای حفظ امنیت به‌صورت آفلاین نگهداری نمی‌شوند.</p>
      </div>
    </div>
  );
}
