"use client";

import { useEffect } from "react";
import { Icon } from "../components/ui/Icon";

/** خطای غیرمنتظره: جزئیات فنی هرگز نمایش داده نمی‌شود؛ فقط شناسه‌ی پیگیری (digest) */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // گزارش به سرویس خطا در فاز ۸ وصل می‌شود؛ متن خطا در کنسول کاربر چاپ نمی‌شود
  }, [error]);
  return (
    <div className="page-center">
      <div className="card page-card" role="alert">
        <div className="empty-icon">
          <Icon name="alert" />
        </div>
        <h1 style={{ fontSize: "1.6rem" }}>مشکلی پیش آمد</h1>
        <p className="muted">متأسفیم، خطایی رخ داد. لطفاً دوباره تلاش کنید.</p>
        {error.digest ? (
          <p className="field-hint">
            کد پیگیری: <bdi className="ltr">{error.digest}</bdi>
          </p>
        ) : null}
        <button type="button" className="btn" onClick={reset}>
          تلاش دوباره
        </button>
      </div>
    </div>
  );
}
