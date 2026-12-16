"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: ReactNode;
  /** برای اقدام‌های مخرب از «danger» استفاده کنید تا تأیید صریح گرفته شود */
  confirmLabel?: string;
  confirmTone?: "primary" | "danger";
  onConfirm?: () => void;
  cancelLabel?: string;
  loading?: boolean;
}

/** گفتگوی مودال مبتنی بر <dialog> بومی (تله‌ی فوکوس، Esc و backdrop توسط مرورگر) */
export function Dialog({
  open,
  onClose,
  title,
  children,
  confirmLabel,
  confirmTone = "primary",
  onConfirm,
  cancelLabel = "انصراف",
  loading,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // کلیک روی backdrop
      }}
    >
      <div className="dialog-inner">
        <h2 id={titleId} style={{ fontSize: "1.25rem" }}>
          {title}
        </h2>
        {children}
        <div className="dialog-actions">
          {confirmLabel ? (
            <Button variant={confirmTone === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
              {confirmLabel}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
