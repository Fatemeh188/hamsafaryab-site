"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import { LogoMark } from "../ui/Logo";
import { MAIN_NAV, isActive } from "./nav";
import { NAV_BY_ROLE, type Role } from "../../lib/ui/role";
import { RoleSwitch } from "./RoleSwitch";
import { ThemeToggle, type ThemeMode } from "./ThemeToggle";

export function SiteHeader({ user, unread = 0, theme = "system", role = "passenger" }: { user: { displayName: string | null } | null; unread?: number; theme?: ThemeMode; role?: Role }) {
  const nav = user ? NAV_BY_ROLE[role] : MAIN_NAV;
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = drawerRef.current;
    if (!el) return;
    if (drawerOpen && !el.open) el.showModal();
    if (!drawerOpen && el.open) el.close();
  }, [drawerOpen]);

  // با تغییر مسیر، کشو بسته شود
  // (الگوی «تنظیم state هنگام رندر» به‌جای setState داخل effect)
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setDrawerOpen(false);
  }

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href="/" className="brand" aria-label="همسفریاب — صفحه اصلی">
          <LogoMark size={44} />
          <span>
            <span className="brand-name">همسفریاب</span>
            <span className="brand-tag">سفر مشترک دانشجویی</span>
          </span>
        </Link>

        <nav className="nav-desktop" aria-label="ناوبری اصلی">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="nav-link" aria-current={isActive(pathname, n.href) ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          {user ? <RoleSwitch key={role} role={role} /> : null}
          <ThemeToggle initial={theme} />
          {user ? (
            <>
              <Link href="/notifications" className="btn btn-sm btn-ghost bell" aria-label={unread > 0 ? `اعلان‌ها، ${unread > 99 ? "۹۹+" : unread.toLocaleString("fa-IR")} خوانده‌نشده` : "اعلان‌ها"}>
                <Icon name="bell" />
                {unread > 0 ? <span className="bell-dot" aria-hidden="true">{unread > 99 ? "۹۹+" : unread.toLocaleString("fa-IR")}</span> : null}
              </Link>
              <Link href="/profile" className="btn btn-sm btn-secondary">
                <Icon name="user" />
                <span className="hide-sm">{user.displayName ?? "حساب من"}</span>
              </Link>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                aria-label="خروج از حساب"
                onClick={async () => {
                  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => null);
                  router.replace("/");
                  router.refresh();
                }}
              >
                <Icon name="logout" />
                <span className="hide-sm">خروج</span>
              </button>
            </>
          ) : (
            <Link href="/auth" className="btn btn-sm">
              <Icon name="user" />
              ورود<span className="hide-sm"> / ثبت‌نام</span>
            </Link>
          )}
        </div>
        <button type="button" className="nav-toggle" aria-label="باز کردن منو" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}>
          <Icon name="menu" />
        </button>
      </div>

      <dialog ref={drawerRef} className="drawer" aria-label="منوی اصلی" onClose={() => setDrawerOpen(false)} onClick={(e) => e.target === drawerRef.current && setDrawerOpen(false)}>
        <div className="drawer-inner">
          <div className="row" style={{ justifyContent: "space-between", marginBlockEnd: 8 }}>
            <strong>منو</strong>
            <button type="button" className="nav-toggle" aria-label="بستن منو" onClick={() => setDrawerOpen(false)}>
              <Icon name="close" />
            </button>
          </div>
          <nav aria-label="ناوبری موبایل" className="stack" style={{ gap: 4 }}>
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="nav-link" aria-current={isActive(pathname, n.href) ? "page" : undefined}>
                <span className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                  <Icon name={n.icon} />
                  {n.label}
                </span>
              </Link>
            ))}
          </nav>
        </div>
      </dialog>
    </header>
  );
}
