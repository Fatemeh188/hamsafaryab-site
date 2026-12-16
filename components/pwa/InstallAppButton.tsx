"use client";

import { useEffect, useState } from "react";
import { Icon } from "../ui/Icon";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** دکمه‌ی نصب PWA؛ فقط وقتی مرورگر امکان نصب را اعلام کند نمایش داده می‌شود. در iOS راهنمای دستی. */
export function InstallAppButton() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone;
    let alive = true;
    queueMicrotask(() => {
      if (!alive) return;
      setInstalled(standalone);
      setIos(isIos);
    });
    return () => {
      alive = false;
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;
  if (evt) {
    return (
      <button
        type="button"
        className="btn btn-soft btn-sm"
        onClick={async () => {
          await evt.prompt();
          await evt.userChoice;
          setEvt(null);
        }}
      >
        <Icon name="download" />
        نصب برنامه
      </button>
    );
  }
  if (ios) {
    return (
      <p className="field-hint">
        برای نصب در iPhone: دکمه‌ی «اشتراک‌گذاری» و سپس «افزودن به صفحه‌ی اصلی» را بزنید.
      </p>
    );
  }
  return null;
}
