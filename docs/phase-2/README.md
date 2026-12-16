# فاز ۲ — ورود با OTP، نشست‌ها، پروفایل و احراز دانشجو

## چه ساخته شد
- ورود/ثبت‌نام یکپارچه با کد ۶ رقمی پیامکی (`/auth`) → تکمیل پروفایل (`/onboarding`) → ارسال کارت دانشجویی (`/verification`).
- API: `POST /api/auth/otp/request|verify`، `POST /api/auth/logout|logout-all`، `GET|PATCH /api/me`، `GET /api/universities`، `GET|POST /api/verification`، `GET /api/cron/cleanup`.
- ابزار مدیریت CLI (`npm run admin`) برای بررسی مدارک تا ساخت پنل ادمین (فاز ۷).
- معماری درگاه/آداپتور: `Store` (MemoryStore برای تست، DrizzleStore برای تولید)، `SmsProvider`، `StorageProvider`، `RateLimiter`.

## طراحی امنیتی
| موضوع | پیاده‌سازی |
|---|---|
| OTP | ۶ رقم با `crypto.randomInt`؛ فقط HMAC ذخیره می‌شود؛ ۱۲۰ ثانیه اعتبار؛ ۵ تلاش؛ cooldown ۶۰ ثانیه؛ ۵ درخواست/ساعت برای هر شماره و ۲۰ برای هر IP؛ مصرف اتمیک یک‌بار؛ پاسخ عمومی (بدون افشای وجود حساب) |
| نشست | توکن ۲۵۶ بیتی؛ فقط SHA-256 ذخیره می‌شود؛ کوکی `__Host-hs_session` (Secure) در preview/production، `HttpOnly`، `SameSite=Lax`؛ ۳۰ روز لغزان با سقف مطلق ۹۰ روز؛ ابطال تکی و همه |
| CSRF | بررسی `Origin`/`Host` و `Sec-Fetch-Site` برای همه‌ی متدهای تغییردهنده |
| داده‌ی حساس | موبایل و شماره دانشجویی با AES-256-GCM رمز می‌شوند؛ جستجو با HMAC (blind index) |
| مدارک | magic-byte + بازرمزگذاری sharp به JPEG (حذف EXIF/GPS)؛ bucket خصوصی؛ URL امضاشده‌ی ۶۰ ثانیه‌ای فقط برای ناظر/ادمین و با ثبت ممیزی؛ حذف ۳۰ روز پس از تصمیم (کرون روزانه) |
| SMS ماک | در production/preview ممنوع (اعتبارسنج env و `createSmsProvider`)؛ `devCode` فقط در محیط مجاز برگردانده می‌شود |
| سقف حجم | ۴MB (سقف بدنه‌ی توابع Vercel ≈ ۴٫۵MB)؛ کلاینت پیش از ارسال فشرده می‌کند |

## راستی‌آزمایی
**واقعاً اجرا و تأیید شد** (۸۱ تست `node:test` سبز؛ `tsc` سخت‌گیرانه برای server/lib/tests/routes بدون خطای مربوط به کد):
- جریان‌های OTP و نشست (انقضا، قفل ۵ تلاش، هم‌زمانی، cooldown، سقف‌ها، ضد enumeration، کاربر مسدود)؛
- پروفایل و احراز (اعتبارسنجی، یکتایی شماره، قفل pending، ریست پس از تغییر، دو ارسال هم‌زمان، نقش‌ها، ممیزی، پاک‌سازی)؛
- route handlerها با `Request` واقعی (کوکی، CSRF، آپلود multipart، سقف حجم، بدنه‌ی خراب، کلید cron)؛
- SigV4 با بردار رسمی AWS؛ حذف EXIF با sharp واقعی.

**تأییدنشده در محیط ساخت (بدون نصب بسته/شبکه) — پیش از پایلوت خودتان اجرا کنید:**
1. `npm install && npm run check` (eslint، `next build`، tsc کامل با تایپ‌های React/Next).
2. `DrizzleStore`، schema و migrationها روی Postgres واقعی (`db:generate`, `db:migrate`).
3. آداپتور کاوه‌نگار با کلید سندباکس؛ اتصال واقعی S3/R2.
4. صفحات UI (`/auth`، `/onboarding`، `/verification`) در مرورگر؛ CSP در `proxy.ts`؛ رفتار Service Worker.

## انحراف‌ها و ریسک‌های شناخته‌شده
- **CSRF**: به‌جای double-submit token از Origin/Fetch-Metadata استفاده شد (انحراف مستند از طرح فاز ۰).
- **قفل سهمیه‌ی شماره**: مهاجم می‌تواند ۵ درخواست/ساعت یک شماره‌ی قربانی را مصرف کند (DoS روی ورود او). سقف IP و cooldown آن را کند می‌کنند، حذفش نمی‌کنند؛ در فاز ۸ CAPTCHA/نشانه‌ی دستگاه بررسی شود.
- ورود Google از مرجع بصری حذف شد (تصمیم فاز ۰)؛ دو تب ورود/ثبت‌نام یکی شد.

## راه‌اندازی اولیه
```bash
cp .env.example .env.local       # رازها را با openssl rand -base64 32 بسازید
docker compose up -d
npm run db:extensions && npm run db:generate && npm run db:migrate
npm run db:seed                  # فهرست نمونه‌ی دانشگاه‌ها
npm run admin -- create-admin 09xxxxxxxxx
# بررسی مدارک: ADMIN_PHONE=09xxxxxxxxx npm run admin -- verifications
```
در production باید `DATABASE_URL`، `REDIS_REST_*`، `STORAGE_*`، `SMS_API_KEY`/`SMS_TEMPLATE`، سه راز و `CRON_SECRET` تنظیم باشند؛ وگرنه برنامه عمداً بالا نمی‌آید.
