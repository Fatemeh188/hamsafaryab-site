# ۰۷ — مدل تهدید و برنامه امنیتی

مبنا: OWASP ASVS (سطح ۲ هدف) و OWASP Top 10. **هیچ ادعای «کاملاً امن» نمی‌شود**؛ در پایان هر فاز فقط آنچه تست شده و آنچه باقی است گزارش می‌شود.

## دارایی‌ها
شماره موبایل · مدارک دانشجویی · شماره دانشجویی · پلاک · پیام‌ها · مختصات دقیق سوار/پیاده · نشست‌ها · اختیارات ادمین.

## مرزهای اعتماد
مرورگر (غیرقابل‌اعتماد) ↔ Edge/Middleware ↔ Server (دامنه) ↔ DB/Redis/Storage ↔ سرویس‌های خارجی.

## تهدیدها (STRIDE خلاصه) و کنترل‌ها

| # | تهدید | کنترل | تست |
|---|---|---|---|
| T1 | جعل/بروت‌فورس OTP | کد ۶ رقمی با `crypto.randomInt`، HMAC با pepper، انقضا ۲ دقیقه، ۵ تلاش، cooldown ۶۰ ثانیه، ۵ درخواست/ساعت برای هر شماره، ۲۰/ساعت برای هر IP، پاسخ یکسان (ضد enumeration) | integration |
| T2 | افشای OTP در production | **env validation در راه‌اندازی:** `SMS_PROVIDER=mock` + `APP_ENV=production` یا `VERCEL_ENV=production` ⇒ سرور بالا نمی‌آید؛ OTP هرگز در پاسخ/لاگ production؛ پنل dev فقط در بیلد local | unit + build check |
| T3 | سرقت/تثبیت نشست | توکن ۲۵۶ بیتی، فقط hash در DB، کوکی `__Host-` HttpOnly Secure SameSite=Lax، چرخش پس از ورود، انقضا ۳۰ روز لغزان، revoke، بدون localStorage | integration |
| T4 | CSRF | بررسی Origin/Sec-Fetch-Site + توکن double-submit برای mutationها | integration |
| T5 | IDOR/BOLA | کوئری‌ها با شرط مالکیت/عضویت؛ ۴۰۴ برای منبع غیرمجاز؛ تست ماتریسی کاربر A↔B برای هر endpoint | **authz suite** |
| T6 | ارتقای دسترسی به ادمین | middleware + بررسی در handler؛ ادمین اول فقط CLI؛ mass-assignment ممنوع (Zod `.strict()`) | authz |
| T7 | overbooking/race | `FOR UPDATE` + `UPDATE … WHERE seats_available>=n` + CHECK DB + unique جزئی | **concurrency** (۵۰ درخواست هم‌زمان) |
| T8 | دست‌کاری قیمت/ظرفیت | محاسبه و اعتبارسنجی سمت سرور؛ تنظیمات پلتفرم | unit |
| T9 | XSS | React escape پیش‌فرض، بدون `dangerouslySetInnerHTML` برای محتوای کاربر، CSP سخت‌گیر (nonce)، `X-Content-Type-Options` | e2e + headers test |
| T10 | آپلود مخرب | محدودیت اندازه/نوع، magic bytes، re-encode تصویر، bucket خصوصی، نام تصادفی، بدون اجرای محتوا | integration |
| T11 | افشای مدارک | signed URL کوتاه‌عمر فقط ناظر؛ ثبت هر دسترسی؛ حذف خودکار | integration |
| T12 | SSRF/Open redirect | هیچ fetch به URL کاربر؛ `next` فقط مسیر داخلی allow-list | unit |
| T13 | SQL injection | Drizzle پارامتری؛ SQL خام فقط با پارامتر | static + unit |
| T14 | اسپم پیام/گزارش/درخواست | rate-limit هر کاربر، سقف ۵ پیام قبل از پاسخ، بلاک | integration |
| T15 | آزار و ردیابی کاربر | نقطه دقیق فقط پس از تأیید؛ موبایل هرگز نمایش داده نمی‌شود؛ بلاک و گزارش | e2e |
| T16 | نشت اطلاعات در لاگ/خطا | ردکت، خطای عمومی، `requestId` | unit |
| T17 | زنجیره تأمین | `npm audit`, lockfile، Dependabot، CodeQL/Semgrep در CI | CI |
| T18 | PWA cache کردن داده خصوصی | SW فقط assets ایستا؛ `Cache-Control: private, no-store` روی API/صفحات احرازشده؛ پاک‌سازی کش هنگام خروج | manifest/SW test |
| T19 | سوءاستفاده ادمین | ممیزی غیرقابل‌ویرایش، تأیید دومرحله‌ای اقدامات مخرب، حداقل دسترسی | admin suite |
| T20 | ماک SMS در preview | preview ها `APP_ENV=preview` با دیتابیس جدا؛ mock فقط local/test | env test |

## سربرگ‌ها
`Content-Security-Policy` (default-src 'self'، nonce برای اسکریپت، connect-src محدود به دامنه‌های نقشه/real-time)، `Strict-Transport-Security`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (geolocation فقط self، دوربین/میکروفون خاموش).

## ریسک‌های باقی‌مانده (از همین حالا)
تحریم/محدودیت دسترسی به زیرساخت‌های خارجی؛ کیفیت و هزینه پیامک ایرانی؛ بازبینی دستی مدارک (خطای انسانی)؛ ایمنی فیزیکی سفر قابل‌تضمین نیست (باید در UI و قوانین صریح باشد).
