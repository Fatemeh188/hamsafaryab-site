import type { NavItem } from "../../components/layout/nav";

/**
 * نقش فعال کاربر در رابط (فقط نمایش؛ مجوزها همچنان سمت سرور و بر اساس داده‌ی واقعی‌اند).
 * هر دانشجو می‌تواند هم مسافر باشد هم راننده؛ این انتخاب فقط تعیین می‌کند منو و داشبورد کدام مسیر را پررنگ کنند.
 */
export type Role = "passenger" | "driver";
export const ROLE_COOKIE = "hs_role";
export const ROLES: readonly Role[] = ["passenger", "driver"];
export const ROLE_LABELS: Record<Role, string> = { passenger: "مسافر", driver: "راننده" };

export function parseRole(v: unknown): Role {
  return v === "driver" ? "driver" : "passenger";
}

export const NAV_BY_ROLE: Record<Role, readonly NavItem[]> = {
  passenger: [
    { href: "/", label: "خانه", icon: "home" },
    { href: "/search", label: "جستجوی سفر", icon: "search" },
    { href: "/requests", label: "درخواست‌های من", icon: "send" },
    { href: "/groups", label: "گروه تاکسی", icon: "users" },
    { href: "/messages", label: "پیام‌ها", icon: "chat" },
    { href: "/dashboard", label: "داشبورد", icon: "user" },
  ],
  driver: [
    { href: "/", label: "خانه", icon: "home" },
    { href: "/rides/new", label: "ثبت سفر", icon: "plus" },
    { href: "/rides/mine", label: "سفرهای من", icon: "car" },
    { href: "/vehicles", label: "خودروهای من", icon: "car" },
    { href: "/messages", label: "پیام‌ها", icon: "chat" },
    { href: "/dashboard", label: "داشبورد", icon: "user" },
  ],
};

export const BOTTOM_BY_ROLE: Record<Role, readonly NavItem[]> = {
  passenger: [
    { href: "/", label: "خانه", icon: "home" },
    { href: "/search", label: "جستجو", icon: "search" },
    { href: "/requests", label: "درخواست‌ها", icon: "send" },
    { href: "/profile", label: "حساب", icon: "user" },
  ],
  driver: [
    { href: "/", label: "خانه", icon: "home" },
    { href: "/rides/new", label: "ثبت سفر", icon: "plus" },
    { href: "/rides/mine", label: "سفرها", icon: "calendar" },
    { href: "/vehicles", label: "خودرو", icon: "car" },
    { href: "/profile", label: "حساب", icon: "user" },
  ],
};
