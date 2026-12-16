"use client";

/** آخرین خط دفاع: وقتی خود layout خطا بدهد. استایل درون‌خطی چون globals.css ممکن است بارگذاری نشده باشد. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fa" dir="rtl">
      <body style={{ fontFamily: "system-ui, Tahoma, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, background: "#f6f9ff", color: "#0c1f4d", textAlign: "center", padding: 16 }}>
        <div>
          <h1>مشکلی پیش آمد</h1>
          <p>لطفاً صفحه را دوباره بارگذاری کنید.</p>
          <button type="button" onClick={reset} style={{ padding: "12px 24px", borderRadius: 14, border: 0, background: "#0d2b6e", color: "#fff", fontSize: 16, cursor: "pointer" }}>
            تلاش دوباره
          </button>
        </div>
      </body>
    </html>
  );
}
