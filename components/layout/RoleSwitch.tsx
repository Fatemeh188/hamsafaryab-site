"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROLES, ROLE_LABELS, type Role } from "../../lib/ui/role";

/** کلید «مسافر | راننده»؛ انتخاب در یک کوکی ساده ذخیره می‌شود و منو/داشبورد را با همان نقش نشان می‌دهد */
export function RoleSwitch({ role }: { role: Role }) {
  const router = useRouter();
  const [current, setCurrent] = useState<Role>(role);
  const [busy, setBusy] = useState(false);

  async function pick(next: Role) {
    if (next === current || busy) return;
    setBusy(true);
    setCurrent(next);
    try {
      await fetch("/api/role", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: next }) });
    } catch {
      /* بدون کوکی هم رابط کار می‌کند؛ فقط انتخاب ماندگار نمی‌شود */
    } finally {
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <div className="role-switch" role="group" aria-label="نقش فعال">
      {ROLES.map((r) => (
        <button key={r} type="button" className="role-opt" aria-pressed={current === r} onClick={() => pick(r)}>
          {ROLE_LABELS[r]}
        </button>
      ))}
    </div>
  );
}
