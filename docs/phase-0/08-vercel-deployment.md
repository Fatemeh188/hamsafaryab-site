# ۰۸ — معماری استقرار (Vercel) و وابستگی‌های خارجی

```mermaid
flowchart TB
  GH["GitHub (main / PR)"] --> V["Vercel Project"]
  V --> PROD["Production\n(دامنه + HTTPS)"]
  V --> PREV["Preview (هر PR)"]
  PROD --> DBP[("Postgres prod\n(pooled)")]
  PREV --> DBV[("Postgres preview/branch\nداده تستی")]
  PROD --> R1[("Redis prod")]
  PREV --> R2[("Redis preview")]
  PROD --> S1["Storage prod"]
  PREV --> S2["Storage preview"]
  PROD --> EXT["SMS · Map · Realtime"]
  PREV -. "کلید جدا / mock" .-> EXT
```

## محیط‌ها
| محیط | `APP_ENV` | SMS | دیتابیس |
|---|---|---|---|
| local | `local` | mock + پنل OTP توسعه | Postgres محلی (Docker) |
| test (CI) | `test` | mock | Postgres موقت |
| preview | `preview` | **mock ممنوع مگر صراحتاً** `ALLOW_MOCK_SMS_IN_PREVIEW=true`؛ پیش‌فرض: provider سندباکس | branch دیتابیس جدا؛ **هرگز** URL production |
| production | `production` | فقط provider واقعی | production |

محافظ: در بوت، `validateEnv()` اگر `APP_ENV=production` و (mock یا `DATABASE_URL` مربوط به preview یا بالعکس) باشد، فرایند را متوقف می‌کند.

## ساختار پروژه (از فاز ۱)
```
app/            # مسیرها (RSC + route handlers)
components/     # سیستم طراحی و کامپوننت‌های صفحه
lib/            # i18n، calendar، utils مشترک
server/         # services، db (drizzle)، adapters، auth
drizzle/        # مایگریشن‌های SQL
tests/          # unit، integration، e2e
public/         # manifest، آیکون‌ها، sw
```

## مایگریشن
در CI: `drizzle-kit migrate` روی preview خودکار؛ روی production پس از تأیید دستی job (GitHub Environment با reviewer). قبل از هر مایگریشن مخرب: snapshot/backup. قاعده expand→contract برای امکان rollback کد.

## محدودیت‌های Vercel که طراحی را شکل داده‌اند
- بدون دیسک پایدار ← Object Storage.
- بدون WebSocket دائمی ← Realtime خارجی + polling fallback.
- پایان‌زمان تابع ← عملیات سنگین (پردازش تصویر) محدود و کوچک؛ پردازش طولانی به job خارجی.
- اتصال DB ← pooler و کلاینت با حداکثر اتصال کم.
- زمان‌بندی ← Vercel Cron (با `CRON_SECRET`)؛ دقت و تعداد طبق پلن.

## وابستگی‌های خارجی و محل اعتبارنامه‌ها
| سرویس | کاربرد | محل کلید |
|---|---|---|
| Postgres (Neon) | داده | Vercel Env (`DATABASE_URL`، pooled) |
| Redis (Upstash) | rate-limit | Vercel Env |
| Object Storage (R2/S3) | فایل‌ها | Vercel Env (کلید حداقل‌دسترسی، جدا برای عمومی/خصوصی) |
| SMS ایرانی | OTP | Vercel Env (production فقط) |
| Neshan | نقشه/مسیر | Env سروری؛ کلید وب جدا با محدودیت دامنه |
| Ably/Pusher | real-time | Env (کلید publish سروری؛ کلاینت فقط توکن کوتاه) |
| Sentry | خطا | Env |

## هشدار مهم: دسترسی از ایران و تحریم
- ممکن است Vercel/Neon/Upstash/Ably/R2 برای حساب‌ها یا کاربران ایرانی محدود یا کند باشند. **پیش از پایلوت** باید با یک حساب واقعی و یک شبکه ایرانی آزمایش شود.
- طراحی عمداً قابل‌انتقال است: Next.js در حالت `standalone` داخل Docker روی میزبان ایرانی، Postgres خودمیزبان، MinIO به‌جای S3، SSE/polling به‌جای Ably. آمادگی این مسیر در فاز ۸ بررسی می‌شود.

## Rollback
Vercel «Instant Rollback» به استقرار قبلی + مایگریشن‌های سازگار با عقب. در صورت مایگریشن ناسازگار: بازیابی از backup (راهنما در فاز ۸).

> هیچ استقرار واقعی انجام یا ادعا نشده است؛ این فقط طرح است.
