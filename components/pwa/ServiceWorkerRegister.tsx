"use client";

import { useEffect } from "react";
import { useToast } from "../ui/Toast";

/** ثبت Service Worker فقط در production؛ با نسخه‌ی جدید، به کاربر پیشنهاد به‌روزرسانی می‌دهد */
export function ServiceWorkerRegister() {
  const toast = useToast();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const build = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
    let reloading = false;

    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker
      .register(`/sw.js?v=${encodeURIComponent(build)}`, { scope: "/" })
      .then((reg) => {
        const offerUpdate = (worker: ServiceWorker) =>
          toast.show("نسخه‌ی جدید همسفریاب آماده است.", {
            actionLabel: "به‌روزرسانی",
            onAction: () => worker.postMessage({ type: "SKIP_WAITING" }),
          });
        if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          w?.addEventListener("statechange", () => {
            if (w.state === "installed" && navigator.serviceWorker.controller) offerUpdate(w);
          });
        });
      })
      .catch(() => {
        /* ثبت SW اختیاری است؛ برنامه بدون آن کار می‌کند */
      });

    return () => navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, [toast]);

  return null;
}
