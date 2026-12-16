# فاز ۱ — زیرساخت پروژه و سیستم طراحی

## تحویل‌شده
| بخش | فایل‌ها |
|---|---|
| پروژه Next.js 16 + TypeScript strict | `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `.nvmrc` |
| امنیت لایه HTTP | `proxy.ts` (CSP با nonce، `x-request-id`)، سربرگ‌های امنیتی در `next.config.ts` |
| اعتبارسنجی env در بوت | `lib/env`, `instrumentation.ts` (production با SMS ماک بالا نمی‌آید) |
| ارقام و قالب‌بندی فارسی | `lib/i18n` (ارقام، تومان، موبایل ایران، امتیاز) |
| تقویم جلالی و زمان تهران | `lib/calendar` (تبدیل، اعتبارسنجی کبیسه، parse/format، Asia/Tehran) |
| لاگ امن | `lib/log` (ردکت موبایل/توکن/OTP/پلاک/مختصات) |
| سیستم طراحی RTL | `app/globals.css`, `components/ui/*` (Button, Field, Select, TextArea, JalaliDatePicker, TimeSelect, Card, Badge, Alert, Stat, Skeleton, EmptyState, Dialog, Toast, Icon ×۳۹، Logo) |
| چیدمان | هدر شیشه‌ای + کشوی موبایل، نوار پایین موبایل، فوتر، صفحه اصلی، ۴۰۴، error، global-error، loading، offline |
| مسیرهای جای‌نگهدار | `/search /auth /rides/new /dashboard /messages /profile` (صفحه «به‌زودی»، `noindex`) |
| PWA | `public/manifest.webmanifest`, آیکون‌ها، `public/sw.js` (فقط پوسته ایستا)، ثبت SW و دکمه نصب |
| دیتابیس | `server/db` (Drizzle + pg، جدول `platform_settings`)، `drizzle.config.ts`, `scripts/db-extensions.ts`, `docker-compose.yml` (PostGIS) |
| سلامت | `GET /api/health` و `GET /api/health/ready` |
| CI | `.github/workflows/ci.yml` |
| صفحه مرجع | `/design-system` (در production ۴۰۴ است) |

## راستی‌آزمایی — چه چیزی واقعاً اجرا شد
**اجرا و تأییدشده (در همین محیط):**
- ۴۲ تست واحد سبز (`tsx --test`)، شامل:
  - تطبیق **تک‌تک روزهای ۱۳۸۰ تا ۱۴۲۰** با تقویم ICU (صفر اختلاف)؛ رفت‌وبرگشت همه روزهای ۱۳۰۰–۱۵۰۰؛ کبیسه‌ها (۱۳۹۹، ۱۴۰۳، ۱۴۰۸)؛ ۳۰ اسفند؛
  - زمان تهران (۱۴۰۵/۰۸/۱۷ ۱۲:۰۰ = ۰۸:۳۰ UTC)، DST تاریخی قبل از ۱۴۰۱؛
  - ارقام فارسی، شماره موبایل (۱۱ فرمت معتبر، ۱۰ نامعتبر)، قالب تومان؛
  - **env: production با SMS ماک رد می‌شود**، رازهای ضعیف رد، پیام خطا مقدار راز را فاش نمی‌کند؛
  - لاگ: موبایل/OTP/توکن/پلاک ردکت می‌شود؛ uuidv7؛ سیاست کش SW (API/صفحات/POST هرگز کش نمی‌شوند).
- `tsc` در حالت strict + `noUncheckedIndexedAccess` روی `lib/`, `server/lib/`, `tests/` بدون خطا.
- رابط با React 19 واقعی SSR و hydrate و در Chromium تست شد (۳۹۰px و ۱۲۸۰px):
  بدون سرریز افقی، بدون خطا/هشدار hydration؛ تقویم جلالی (روزهای گذشته غیرفعال، مقدار ارسالی ISO میلادی، Esc)، Dialog، Toast، کشوی موبایل؛ همه فیلدها برچسب دارند؛ خطای فیلد به `aria-describedby` وصل است؛ هیچ رقم لاتین در متن نمایشی نیست.

**اجرا نشده (نصب بسته در این محیط بسته بود) — شما باید اجرا کنید:**
- `npm install`، `npm run lint`، `npm run typecheck` (با تایپ‌های واقعی React/Next)، `npm run build`.
- کد `server/db/*`، `proxy.ts` (رفتار CSP)، `next/font`، ثبت SW و نصب‌پذیری PWA در مرورگر، `drizzle-kit generate/migrate`.
- نسخه‌ی بسته‌ها (`next ^16`, `drizzle-orm ^0.44`, …) را npm هنگام نصب حل می‌کند؛ اگر نسخه‌ای ناسازگار بود، خطا را برایم بفرستید.

## مراحل اولین اجرا
```bash
cp .env.example .env.local
npm install && git add package-lock.json
npm run check && npm run build
docker compose up -d
export DATABASE_URL=postgres://hamsafaryab:hamsafaryab_dev_only@localhost:5432/hamsafaryab
npm run db:extensions
npm run db:generate      # اولین مایگریشن (platform_settings) را بسازید و commit کنید
npm run db:migrate
npm run dev
```
> CI از `npm ci` استفاده می‌کند؛ پس از اولین `npm install` فایل `package-lock.json` را حتماً commit کنید.

## تغییر نسبت به طرح فاز ۰ (با دلیل)
| کد | تغییر | دلیل |
|---|---|---|
| D-10 | **Tailwind حذف شد؛ CSS ساده با توکن‌ها و ویژگی‌های logical** | قابل راستی‌آزمایی بصری در این محیط، وابستگی کمتر، RTL دقیق‌تر |
| D-11 | تست واحد با **`node:test` + tsx** (به‌جای Vitest) | بدون وابستگی اضافه؛ Vitest در صورت نیاز در فاز ۲ برای DB |
| D-12 | لاگر **داخلی** (به‌جای pino) | قابل تست بدون نصب؛ ردکت ثابت |
| D-13 | Next 16: **`proxy.ts`** به‌جای `middleware.ts` | `middleware` در Next 16 منسوخ شده است |
| D-14 | `/design-system` فقط غیر production | جلوگیری از افشای صفحه داخلی |

## محدودیت‌ها و نکته‌ها
- فرم جستجوی صفحه اصلی عمداً غیرفعال و با عبارت «به‌زودی» است (فاز ۴).
- لینک‌ها به `/auth`, `/search` و… به صفحه «به‌زودی» می‌روند، نه ۴۰۴.
- `style-src 'unsafe-inline'` در CSP فعلاً لازم است؛ در فاز ۸ بازبینی می‌شود.
- آمار صفحه اصلی عمداً وجود ندارد (D-02)؛ از DB در فازهای بعد می‌آید.
- فونت Vazirmatn هنگام build از Google Fonts دانلود و self-host می‌شود؛ build به اینترنت نیاز دارد.
- ریسک شناخته‌شده: برای سایر خطاهای فاز ۰ (دسترسی Vercel از ایران) تغییری نیست.
