import type { IconName } from "../ui/Icon";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

/** ناوبری اصلی (دسکتاپ و کشو) */
export const MAIN_NAV: readonly NavItem[] = [
  { href: "/", label: "خانه", icon: "home" },
  { href: "/search", label: "جستجوی سفر", icon: "search" },
  { href: "/rides/new", label: "ثبت سفر", icon: "plus" },
  { href: "/groups", label: "گروه تاکسی", icon: "users" },
  { href: "/dashboard", label: "داشبورد", icon: "user" },
  { href: "/messages", label: "پیام‌ها", icon: "chat" },
] as const;

/** نوار پایین موبایل (۴ مورد) */
export const BOTTOM_NAV: readonly NavItem[] = [
  { href: "/", label: "خانه", icon: "home" },
  { href: "/search", label: "جستجو", icon: "search" },
  { href: "/rides/new", label: "ثبت سفر", icon: "plus" },
  { href: "/profile", label: "حساب", icon: "user" },
] as const;

/** آیا مسیر فعلی در این آیتم فعال است؟ ("/" فقط با تطبیق دقیق) */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}
