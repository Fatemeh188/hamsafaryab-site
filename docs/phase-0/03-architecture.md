# ۰۳ — معماری سیستم

## ۱) انتخاب فناوری (تصمیم من، با دلیل و مصالحه)

| لایه | انتخاب | چرا | مصالحه / جایگزین |
|---|---|---|---|
| فریم‌ورک | **Next.js (App Router) + TypeScript** | SSR/RSC برای صفحه‌های عمومی سریع و سئو، Route Handlers، یک مخزن برای UI و API، سازگاری کامل با Vercel | جایگزین: Remix/SvelteKit؛ Next.js اکوسیستم و مستندات بیشتری دارد |
| استایل | **Tailwind CSS + کامپوننت‌های خودساخته** با توکن‌های طراحی، منطق RTL با ویژگی‌های logical (`ms-*`, `ps-*`) | کنترل کامل روی تصویر مرجع | کتابخانه‌های UI آماده معمولاً RTL ضعیف دارند |
| فونت | **Vazirmatn** (self-host، متغیر) | شکل‌دهی عالی فارسی؛ ارقام فارسی بومی | — |
| دیتابیس | **PostgreSQL (Neon، منطقه نزدیک اروپا/خاورمیانه)** | تراکنش، قفل ردیفی، محدودیت‌های CHECK/UNIQUE جزئی، PostGIS در دسترس | جایگزین: Supabase/RDS؛ Neon با pooler مناسب serverless است |
| ORM/مایگریشن | **Drizzle ORM + drizzle-kit** | SQL نزدیک، تراکنش و `FOR UPDATE` صریح، نوع‌ایمن | Prisma سنگین‌تر برای Edge/cold start |
| اعتبارسنجی | **Zod** (یک schema مشترک کلاینت/سرور) | قرارداد تایپ‌شده | — |
| احراز هویت | **ساخت دستی کوچک** (OTP + نشست در دیتابیس) | OTP موبایلی ایرانی با کتابخانه‌های آماده نمی‌خواند؛ سطح حمله کم و قابل‌ممیزی | هزینه: باید خودمان با دقت تست کنیم |
| Rate limit | **Upstash Redis** (REST، سازگار با Vercel) | شمارنده اتمی، TTL | جایگزین اضطراری: جدول Postgres |
| ذخیره فایل | **S3-سازگار خصوصی** (Cloudflare R2 یا S3) با signed URL کوتاه‌مدت؛ برای عکس‌های عمومی (پروفایل/خودرو) bucket جدا | Vercel فایل‌سیستم پایدار ندارد؛ مدارک هویتی نباید URL عمومی داشته باشند | آپلود مستقیم کلاینت با presigned POST و محدودیت اندازه/نوع |
| نقشه | **Neshan** پشت `MapProvider`؛ نمایش با MapLibre/SDK نشان | پوشش ایران، برچسب‌های فارسی | شرایط استفاده/هزینه باید تأیید شود (فاز ۴) |
| Real-time | **Ably** (یا Pusher) پشت `RealtimeProvider`؛ **fallback: polling کوتاه با ETag** | Vercel Functions اتصال WebSocket دائمی ندارد | وابستگی خارجی؛ پیام همیشه ابتدا در DB ذخیره می‌شود |
| پیامک | `SmsProvider` interface: `MockSmsProvider` (فقط local/test) + یک provider ایرانی | قید پرامپت | — |
| تست | **Vitest** (unit/integration با Postgres واقعی)، **Playwright** (E2E موبایل/دسکتاپ، RTL) | — | — |
| کیفیت | ESLint، `tsc --noEmit`، `npm audit`، Semgrep/CodeQL در CI | — | — |
| مشاهده‌پذیری | لاگ ساختاریافته (pino) با redaction، Sentry (بدون PII)، لاگ ممیزی در DB | — | — |

## ۲) نمای کلی (فناوری‌خنثی)

```mermaid
flowchart LR
  subgraph Browser["مرورگر / PWA"]
    UI["رابط RTL فارسی\n(صفحات + کامپوننت‌ها)"]
    SW["Service Worker\n(فقط پوسته ایستا)"]
  end

  subgraph Vercel["Vercel (Next.js)"]
    RSC["صفحات سروری (RSC)"]
    API["Route Handlers / Server Actions"]
    MW["Middleware\n(سربرگ امنیتی، CSRF/Origin، نقش)"]
    DOM["لایه دامنه (services)\nauth · rides · requests · chat · groups · reviews · admin"]
    ADP["Adapters\nSms · Map · Realtime · Storage · Notify"]
  end

  DB[("PostgreSQL")]
  RL[("Redis\nrate-limit")]
  OBJ[("Object Storage\nخصوصی / عمومی")]
  SMS["سرویس پیامک"]
  MAP["سرویس نقشه"]
  RT["سرویس Real-time"]

  UI --> MW --> API
  UI --> RSC
  RSC --> DOM
  API --> DOM
  DOM --> DB
  DOM --> RL
  DOM --> ADP
  ADP --> OBJ
  ADP --> SMS
  ADP --> MAP
  ADP --> RT
  RT -. "رویداد" .-> UI
  SW -. "فقط assets ایستا" .- UI
```

## ۳) معماری کلاینت
- **مرزبندی مسیرها:**
  `/` · `/auth` · `/search` · `/rides/[id]` · `/rides/new` · `/dashboard` · `/messages` · `/profile` · `/profile/vehicles` · `/groups` · `/admin/**` · `/offline` · `not-found`
- **سیستم طراحی:** توکن‌های رنگ (navy/blue/pale-blue/near-white)، شعاع‌ها، سایه، تایپوگرافی؛ کامپوننت‌های `Button, Field, Select, Card, Badge, Dialog, Toast, Tabs, Skeleton, EmptyState`.
- **RTL:** `<html lang="fa" dir="rtl">`؛ فقط ویژگی‌های logical CSS؛ آیکون‌های جهت‌دار آینه می‌شوند؛ شماره موبایل/ایمیل/URL با `<bdi>` یا `unicode-bidi: isolate`.
- **قالب‌بندی (یک نقطه حقیقت):** پکیج داخلی `lib/i18n`:
  - `formatNumber/formatMoney/formatPhone` ← ارقام فارسی با `Intl.NumberFormat('fa-IR')` و نقشه ارقام؛
  - `normalizeDigits(input)` ← فارسی/عربی/لاتین به لاتین (مرز ورودی)؛
  - `lib/calendar`: تبدیل جلالی↔میلادی (کتابخانه آزموده‌شده + تست سال کبیسه)، **همه محاسبات در UTC/Instant؛ جلالی فقط در مرز نمایش/ورودی**.
- **فرم‌ها:** React Hook Form + همان Zod schema سرور؛ خطاها فارسی و متصل به فیلد (`aria-describedby`).
- **PWA:** manifest فارسی (`dir: rtl`, `lang: fa`)، Service Worker با Workbox: cache فقط برای `/_next/static`, فونت، آیکون و `/offline`؛ **هیچ پاسخ `/api/*` یا صفحه احرازشده cache نمی‌شود**؛ نسخه‌دهی و پیام «به‌روزرسانی جدید».

## ۴) معماری سرور
- **لایه‌ها:** `app/api` (انتقال HTTP) → `server/services` (قواعد کسب‌وکار، تراکنش‌ها) → `server/db` (Drizzle) ؛ هیچ SQL/منطق دامنه در کامپوننت UI نیست.
- **خطاها:** نوع `AppError(code, httpStatus, publicMessage)`؛ جزئیات داخلی هرگز به کلاینت نمی‌رود؛ شناسه همبستگی (`x-request-id`) در لاگ.
- **کارهای پس‌زمینه:** Vercel Cron (روزانه/ساعتی): انقضای درخواست‌ها، پاک‌سازی OTP/مدارک، اتمام خودکار سفرها، یادآور نظر؛ همه idempotent.
- **Idempotency:** هدر `Idempotency-Key` برای ساخت درخواست/سفر/پیام.

## ۴.۱) الگوریتم اولیه تطبیق مسیر (قابل‌تعویض)

رابط: `RideMatcher.score(query, ride) → { matched: boolean, score: number, reasons[] }`

نسخه ۱ (`ProximityMatcher`):
1. فیلتر سخت در SQL: `status='published'`، `seats_available ≥ q.seats`، بازه زمانی `departure_at ∈ [t - Δ, t + Δ]` (پیش‌فرض Δ=۲ ساعت یا بازه کاربر)، فیلتر قیمت/نوع خودرو/امتیاز.
2. نزدیکی مکانی با PostGIS (`ST_DWithin` روی geography): فاصله مبدأ کاربر تا **هر نقطه سوار مجاز** ≤ ۳ کیلومتر و مقصد تا **هر نقطه پیاده** ≤ ۳ کیلومتر.
3. **جهت:** نقطه سوار باید روی مسیر راننده **قبل از** نقطه پیاده باشد (`ST_LineLocatePoint(route, pickup) < ST_LineLocatePoint(route, dropoff)`)، وگرنه رد.
4. امتیاز = وزن‌دار(فاصله سوار، فاصله پیاده، اختلاف زمان، امتیاز راننده) برای مرتب‌سازی.

محدودیت‌های شناخته‌شده: فاصله مستقیم (نه پیاده‌روی)؛ بدون ترافیک؛ مسیرهای بدون هندسه به نزدیکی مبدأ/مقصد برمی‌گردند؛ نام شهر برابر **به‌تنهایی** هرگز تطبیق نیست.

## ۴.۲) Real-time چت (سازگار با Vercel)
1. کلاینت پیام را با `POST /api/conversations/:id/messages` می‌فرستد.
2. سرور عضویت را بررسی می‌کند → **در DB ذخیره می‌کند** → سپس رویداد را (فقط شناسه پیام، بدون متن) از طریق `RealtimeProvider` به کانال خصوصی کاربران منتشر می‌کند.
3. کلاینت با دریافت رویداد پیام را از API می‌خواند (احراز دوباره). توکن اشتراک کانال را سرور با عمر کوتاه و محدود به همان کاربر صادر می‌کند.
4. اگر real-time در دسترس نباشد: polling هر ۸ ثانیه با `If-None-Match` در صفحه چت باز.

## ۵) ذخیره‌سازی فایل
| نوع | Bucket | دسترسی | اعتبارسنجی |
|---|---|---|---|
| مدارک احراز | خصوصی | signed URL ۶۰ ثانیه‌ای فقط برای ناظر/ادمین در حین بازبینی؛ ثبت دسترسی در لاگ ممیزی | حداکثر ۵MB، `image/jpeg|png|webp`، بررسی magic bytes، حذف EXIF، نام تصادفی |
| عکس پروفایل/خودرو | عمومی (CDN) | عمومی با نام تصادفی | حداکثر ۲MB، همان بررسی‌ها، تغییر اندازه سمت سرور |

## ۶) Adapterها (مرز تعویض سرویس)
`SmsProvider` · `MapProvider(geocode, reverse, directions, tiles)` · `RealtimeProvider(publish, authorize)` · `StorageProvider(presign, delete)` · `NotificationChannel(inApp, push?, sms?)` · (آینده) `RideHailingProvider`.

## ۷) مشاهده‌پذیری
لاگ JSON با ردکت (`phone`, `otp`, `plate`, `token`, مختصات دقیق)؛ Sentry با `beforeSend` حذف PII؛ جدول `admin_audit_logs`؛ شاخص‌های عملیاتی (نرخ خطای OTP، تأخیر جستجو، تعداد `409` ظرفیت) بدون داده شخصی.
