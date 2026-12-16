"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "../ui/Icon";
import { BOTTOM_NAV, isActive } from "./nav";
import { BOTTOM_BY_ROLE, type Role } from "../../lib/ui/role";

/** نوار ناوبری پایین (فقط موبایل/تبلت کوچک) */
export function BottomNav({ role = "passenger", signedIn = false }: { role?: Role; signedIn?: boolean }) {
  const pathname = usePathname() ?? "/";
  const items = signedIn ? BOTTOM_BY_ROLE[role] : BOTTOM_NAV;
  return (
    <nav className="bottom-nav" aria-label="ناوبری سریع">
      {items.map((n) => (
        <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined}>
          <Icon name={n.icon} />
          {n.label}
        </Link>
      ))}
    </nav>
  );
}
