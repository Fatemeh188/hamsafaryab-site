"use client";

import { useState } from "react";
import { Alert, Badge, Card, CardTitle, EmptyState, Skeleton, Stat } from "./ui/Card";
import { Button, LinkButton } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { SelectField, TextAreaField, TextField } from "./ui/Field";
import { ICON_NAMES, Icon } from "./ui/Icon";
import { JalaliDatePicker } from "./ui/JalaliDatePicker";
import { LogoMark } from "./ui/Logo";
import { TimeSelect } from "./ui/TimeSelect";
import { useToast } from "./ui/Toast";
import { formatNumber, formatPhoneDisplay, formatRating, formatToman } from "../lib/i18n";
import { formatJalaliDateTime } from "../lib/calendar";

const SWATCHES: [string, string][] = [
  ["--navy-900", "#0a2159"],
  ["--navy-800", "#0d2b6e"],
  ["--navy-700", "#14398a"],
  ["--blue-600", "#2457d6"],
  ["--blue-500", "#3b74e8"],
  ["--blue-300", "#9bbcf5"],
  ["--blue-200", "#c9daf9"],
  ["--blue-100", "#e3ecfd"],
  ["--blue-50", "#f1f6ff"],
  ["--paper", "#f6f9ff"],
  ["--success", "#17724a"],
  ["--warning", "#8a5300"],
  ["--danger", "#b3261e"],
];

/** صفحه‌ی مرجع سیستم طراحی (فقط در محیط‌های غیر production در دسترس است) */
export function DesignSystemShowcase() {
  const [dialog, setDialog] = useState(false);
  const toast = useToast();
  return (
    <div className="container section">
      <div className="stack-lg">
        <div className="row" style={{ gap: 14 }}>
          <LogoMark size={56} title="لوگوی همسفریاب" />
          <div>
            <h1 style={{ fontSize: "2rem" }}>سیستم طراحی همسفریاب</h1>
            <p className="muted">توکن‌ها، کامپوننت‌ها و قالب‌بندی فارسی — مرجع فاز ۱</p>
          </div>
        </div>

        <section className="ds-section" aria-labelledby="ds-colors">
          <h2 id="ds-colors">رنگ‌ها</h2>
          <div className="ds-swatches">
            {SWATCHES.map(([name, hex]) => (
              <div key={name} className="ds-swatch">
                <i style={{ background: hex }} />
                <span>
                  <bdi className="ltr">{name}</bdi>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="ds-section" aria-labelledby="ds-type">
          <h2 id="ds-type">تایپوگرافی و قالب‌بندی</h2>
          <h1 style={{ fontSize: "2.4rem" }}>تیتر اصلی صفحه</h1>
          <h2>تیتر بخش</h2>
          <h3>تیتر کارت</h3>
          <p>
            متن عادی با فونت Vazirmatn و ارتفاع خط مناسب خواندن فارسی. نمونه‌ی ترکیب با متن لاتین: <bdi>Next.js 16</bdi> و ارقام فارسی
            مثل {formatNumber(1405)}.
          </p>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <Stat icon="wallet" value={formatToman(1050000)} label="قیمت هر نفر" />
            <Stat icon="star" value={formatRating(4.8)} label="امتیاز" />
            <Stat icon="seat" value={formatNumber(3)} label="صندلی خالی" />
            <Stat icon="user" value={<bdi className="ltr">{formatPhoneDisplay("+989123456789")}</bdi>} label="شماره (جداشده از جهت)" />
          </div>
          <p className="muted">تاریخ و ساعت (جلالی، وقت تهران): {formatJalaliDateTime(new Date("2026-11-16T15:00:00Z"), "weekday-long")}</p>
        </section>

        <section className="ds-section" aria-labelledby="ds-buttons">
          <h2 id="ds-buttons">دکمه‌ها</h2>
          <div className="row">
            <Button>اصلی</Button>
            <Button variant="secondary">ثانویه</Button>
            <Button variant="soft">ملایم</Button>
            <Button variant="ghost">شفاف</Button>
            <Button variant="danger">مخرب</Button>
            <Button disabled>غیرفعال</Button>
            <Button loading>در حال ارسال</Button>
          </div>
          <div className="row">
            <Button size="sm">کوچک</Button>
            <Button size="lg">
              بزرگ <Icon name="arrow-forward" />
            </Button>
            <LinkButton href="/search" variant="secondary" pill>
              لینک با ظاهر دکمه
            </LinkButton>
          </div>
        </section>

        <section className="ds-section" aria-labelledby="ds-forms">
          <h2 id="ds-forms">فرم‌ها</h2>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
            <TextField label="مبدأ" icon="pin" placeholder="مثلاً: دانشگاه تهران" hint="نام شهر یا مکان شناخته‌شده" />
            <TextField label="شماره موبایل" icon="user" placeholder="۰۹۱۲۳۴۵۶۷۸۹" dir="ltr" inputMode="tel" required />
            <TextField label="قیمت (تومان)" icon="wallet" error="قیمت باید بین ۱۰٬۰۰۰ تا ۵٬۰۰۰٬۰۰۰ تومان باشد." defaultValue="۲۰" />
            <SelectField label="نوع خودرو" placeholder="انتخاب کنید" options={[{ value: "sedan", label: "سواری" }, { value: "economy", label: "اقتصادی" }, { value: "luxury", label: "لوکس" }]} />
            <JalaliDatePicker label="تاریخ حرکت" name="ds-date" minToday required />
            <TimeSelect label="ساعت حرکت" name="ds-time" step={30} />
          </div>
          <TextAreaField label="توضیحات" placeholder="هر نکته‌ای که همسفران باید بدانند…" hint="حداکثر ۵۰۰ نویسه" />
        </section>

        <section className="ds-section" aria-labelledby="ds-feedback">
          <h2 id="ds-feedback">بازخورد و وضعیت</h2>
          <div className="row">
            <Badge tone="success">احراز شده</Badge>
            <Badge tone="warning">در انتظار تأیید</Badge>
            <Badge tone="danger">رد شده</Badge>
            <Badge tone="info">جدید</Badge>
            <Badge tone="neutral">پایان‌یافته</Badge>
          </div>
          <Alert tone="info">اطلاعیه‌ی عمومی با آیکون و متن.</Alert>
          <Alert tone="warning">هشدار: ظرفیت سفر رو به اتمام است.</Alert>
          <Alert tone="danger">خطا: درخواست ثبت نشد.</Alert>
          <Alert tone="success">درخواست شما ارسال شد.</Alert>
          <div className="row">
            <Button variant="secondary" onClick={() => toast.show("پیام عادی")}>Toast عادی</Button>
            <Button variant="secondary" onClick={() => toast.show("با موفقیت ذخیره شد", { tone: "success" })}>Toast موفق</Button>
            <Button variant="secondary" onClick={() => toast.show("ذخیره نشد", { tone: "error" })}>Toast خطا</Button>
            <Button variant="secondary" onClick={() => setDialog(true)}>باز کردن Dialog</Button>
          </div>
          <Dialog open={dialog} onClose={() => setDialog(false)} title="لغو درخواست؟" confirmLabel="بله، لغو شود" confirmTone="danger" onConfirm={() => setDialog(false)}>
            <p>با لغو درخواست، صندلی برای دیگران آزاد می‌شود.</p>
          </Dialog>
        </section>

        <section className="ds-section" aria-labelledby="ds-cards">
          <h2 id="ds-cards">کارت، اسکلت و حالت خالی</h2>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
            <Card>
              <CardTitle icon="car">کارت عادی</CardTitle>
              <p className="muted">محتوای کارت با فاصله‌گذاری استاندارد.</p>
            </Card>
            <Card soft>
              <CardTitle icon="shield">کارت ملایم</CardTitle>
              <p className="muted">برای بخش‌های اطلاعاتی.</p>
            </Card>
            <Card>
              <div className="stack" aria-label="در حال بارگذاری">
                <Skeleton height={20} width="60%" />
                <Skeleton height={14} />
                <Skeleton height={14} width="80%" />
              </div>
            </Card>
          </div>
          <Card>
            <EmptyState icon="search" title="سفری پیدا نشد" action={<Button variant="secondary">تغییر فیلترها</Button>}>
              فیلترها را تغییر دهید یا تاریخ دیگری را امتحان کنید.
            </EmptyState>
          </Card>
        </section>

        <section className="ds-section" aria-labelledby="ds-icons">
          <h2 id="ds-icons">آیکون‌ها</h2>
          <div className="ds-icons">
            {ICON_NAMES.map((n) => (
              <div key={n} className="ds-icon">
                <Icon name={n} />
                <bdi className="ltr">{n}</bdi>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
