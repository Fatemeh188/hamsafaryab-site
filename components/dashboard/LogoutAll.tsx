"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { api, type ApiError } from "../auth/api";

export function LogoutAll() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run() {
    if (!window.confirm("از همه‌ی دستگاه‌ها (از جمله این دستگاه) خارج شوید؟")) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/logout-all", { method: "POST", json: {} });
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError((e as ApiError).message);
      setBusy(false);
    }
  }
  return (
    <>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Button variant="secondary" loading={busy} onClick={run}>خروج از همه‌ی دستگاه‌ها</Button>
    </>
  );
}
