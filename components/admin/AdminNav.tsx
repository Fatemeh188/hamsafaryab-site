import Link from "next/link";

export function AdminNav({ isAdmin }: { isAdmin: boolean }) {
  return (
    <nav className="row" aria-label="پنل مدیریت">
      <Link href="/admin" className="btn btn-secondary btn-sm">نمای کلی</Link>
      <Link href="/admin/reports" className="btn btn-secondary btn-sm">گزارش‌ها</Link>
      <Link href="/admin/verifications" className="btn btn-secondary btn-sm">احراز دانشجویی</Link>
      {isAdmin ? <Link href="/admin/stats" className="btn btn-secondary btn-sm">آمار</Link> : null}
      {isAdmin ? <Link href="/admin/audit" className="btn btn-secondary btn-sm">لاگ ممیزی</Link> : null}
    </nav>
  );
}
