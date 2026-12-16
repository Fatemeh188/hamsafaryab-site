"use client";

import { useState } from "react";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { EMERGENCY_NUMBERS } from "../../lib/share";
import { toPersianDigits } from "../../lib/i18n/digits";

/**
 * تماس اضطراری: فقط شماره‌گیری ۱۱۰/۱۱۵ از خودِ گوشی. همسفریاب پاسخ‌گوی اضطراری نیست و چیزی به کسی ارسال نمی‌کند؛
 * این را صریح می‌گوییم تا حس امنیت کاذب ایجاد نشود.
 */
export function SosButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
        <Icon name="alert" />
        تماس اضطراری
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="تماس اضطراری" cancelLabel="بستن">
        <div className="stack" style={{ gap: 12 }}>
          <Alert tone="warning">همسفریاب خدمات اضطراری ندارد و با زدن این دکمه به هیچ‌کس خبری نمی‌رسد. در خطر فوری مستقیم با شماره‌های زیر تماس بگیرید.</Alert>
          <div className="row">
            {EMERGENCY_NUMBERS.map((n) => (
              <a key={n.number} className="btn btn-danger" href={`tel:${n.number}`} dir="ltr">
                <Icon name="alert" />
                {toPersianDigits(n.number)} — {n.label}
              </a>
            ))}
          </div>
          <p className="muted">برای خبر دادن به نزدیکان، از «اشتراک سفر با نزدیکان» در همین صفحه استفاده کنید.</p>
          <a href="#share" className="btn btn-secondary" onClick={() => setOpen(false)}>رفتن به اشتراک سفر</a>
        </div>
      </Dialog>
    </>
  );
}
