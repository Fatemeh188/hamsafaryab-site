"use client";

import { useState } from "react";

export type ThemeMode = "light" | "dark" | "system";
export const THEME_COOKIE = "hs_theme";

/** دکمه‌ی تغییر پوسته؛ انتخاب را سرور در یک کوکی ساده (بدون داده‌ی شخصی) ذخیره می‌کند تا سرور از همان بارگذاری اول درست رندر کند (بدون پرش رنگ) */
export function ThemeToggle({ initial }: { initial: ThemeMode }) {
  const [mode, setMode] = useState<ThemeMode>(initial);

  function toggle() {
    const root = document.documentElement;
    const current = root.dataset.theme === "dark" || root.dataset.theme === "light" ? root.dataset.theme : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    const next: ThemeMode = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    void fetch("/api/theme", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: next }) }).catch(() => null);
    setMode(next);
  }

  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label="تغییر پوسته‌ی سایت (روشن یا تاریک)" title="روشن / تاریک">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {mode === "dark" ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
          </>
        ) : mode === "light" ? (
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" />
          </>
        )}
      </svg>
    </button>
  );
}
