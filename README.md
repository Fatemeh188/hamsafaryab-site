# همسفریاب (HamSafaryab)

پلتفرم هم‌سفری دانشجویی (خودروی شخصی + گروه تاکسی اینترنتی) — فارسی، RTL، تقویم جلالی، ارقام فارسی، PWA، هدف استقرار: Vercel.

## وضعیت فعلی: **فاز ۱۳ — نقشه‌ی آماده‌ی اتصال**

| فاز | وضعیت |
|---|---|
| ۰ معماری | ✅ تحویل شد |
| ۱ زیرساخت و سیستم طراحی | ✅ تحویل شد ([گزارش](docs/phase-1/README.md)) |
| ۲ احراز و ثبت‌نام | ✅ تحویل شد ([گزارش](docs/phase-2/README.md)) |
| ۳ خودرو و ثبت سفر | ✅ تحویل شد ([گزارش](docs/phase-3/README.md)) |
| ۴ جستجو و درخواست‌ها | ✅ تحویل شد ([گزارش](docs/phase-4/README.md)) |
| ۵ داشبورد و پروفایل | ✅ تحویل شد ([گزارش](docs/phase-5/README.md)) |
| ۶ پیام‌رسانی و گروه تاکسی | ✅ تحویل شد ([گزارش](docs/phase-6/README.md)) |
| ۷ نظرات، گزارش و ادمین | ✅ تحویل شد ([گزارش](docs/phase-7/README.md)) |
| ۸ سخت‌سازی و آماده‌سازی تولید | ✅ تحویل شد ([گزارش](docs/phase-8/README.md) · [Runbook](docs/phase-8/runbook.md) · [ریسک‌ها](docs/phase-8/risk-report.md)) |
| ۹ صفحات اطلاعاتی + نمایه‌ی راننده | ✅ تحویل شد ([گزارش](docs/phase-9/README.md)) |
| ۱۰ اشتراک سفر + تماس اضطراری | ✅ تحویل شد ([گزارش](docs/phase-10/README.md)) — **نیازمند مایگریشن دیتابیس** |
| ۱۱ حذف حساب + دانلود داده‌ها | ✅ تحویل شد ([گزارش](docs/phase-11/README.md)) — **نیازمند مایگریشن دیتابیس** |
| ۱۲ آمار ادمین | ✅ تحویل شد ([گزارش](docs/phase-12/README.md)) |
| ۱۳ نقشه (آماده‌ی اتصال) | ✅ ساختار و حالت بدون کلید تحویل شد؛ **نقشه‌ی واقعی با کلید نشان هنوز راستی‌آزمایی نشده** ([گزارش](docs/phase-13/README.md)) |

## اسناد فاز ۰ (`docs/phase-0/`)
1. [تصمیم‌ها و پرسش‌ها](docs/phase-0/01-decisions-and-questions.md)
2. [نقش‌ها و دسترسی](docs/phase-0/02-roles-permissions.md)
3. [معماری](docs/phase-0/03-architecture.md)
4. [مدل داده + ER](docs/phase-0/04-data-model.md)
5. [جریان‌های داده](docs/phase-0/05-data-flows.md)
6. [قرارداد API](docs/phase-0/06-api-contract.md)
7. [مدل تهدید](docs/phase-0/07-security-threat-model.md)
8. [استقرار Vercel](docs/phase-0/08-vercel-deployment.md)
9. [برنامه فازها و تست](docs/phase-0/09-implementation-plan.md)
10. [نگاشت تصاویر مرجع](docs/phase-0/10-design-reference-map.md)

مرجع‌های بصری: `docs/design-references/` · پرامپت اصلی: `docs/original/`.

> نمودارها با Mermaid نوشته شده‌اند و در GitHub به‌صورت خودکار نمایش داده می‌شوند.

## اجرای محلی
```bash
cp .env.example .env.local      # مقادیر را ویرایش کنید
npm install                     # package-lock.json ساخته می‌شود؛ آن را commit کنید
docker compose up -d            # Postgres + PostGIS
npm run db:extensions && npm run db:generate && npm run db:migrate && npm run db:harden && npm run db:seed
npm run dev                     # http://localhost:3000  ·  /design-system
npm run check                   # lint + typecheck + test
```
جزئیات و وضعیت راستی‌آزمایی: [فاز ۱۳](docs/phase-13/README.md) · [فاز ۱۲](docs/phase-12/README.md) · [فاز ۱۱](docs/phase-11/README.md) · [فاز ۱۰](docs/phase-10/README.md) · [فاز ۹](docs/phase-9/README.md) · [فاز ۸](docs/phase-8/README.md) · [فاز ۷](docs/phase-7/README.md) · [فاز ۶](docs/phase-6/README.md) · [فاز ۵](docs/phase-5/README.md) · [فاز ۴](docs/phase-4/README.md) · [فاز ۳](docs/phase-3/README.md) · [فاز ۲](docs/phase-2/README.md) · [فاز ۱](docs/phase-1/README.md)

## قرار دادن روی GitHub
```bash
unzip hamsafaryab-phase-8.zip && cd hamsafaryab
git init && git add . && git commit -m "feat: hamsafaryab phases 0-8"
git branch -M main
git remote add origin git@github.com:<USER>/hamsafaryab.git
git push -u origin main
```
پیشنهاد: برای هر فاز یک branch (`phase-8`, …) و یک Pull Request بسازید.

## نکته امنیتی
فایل `.env.example` فقط مقادیر جایگزین دارد. `.env` را هرگز commit نکنید.
