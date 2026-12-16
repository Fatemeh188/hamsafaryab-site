# ۰۶ — پیشنهاد قرارداد API

قراردادهای عمومی: JSON، UTF-8؛ زمان‌ها ISO-8601 UTC؛ پول: عدد صحیح تومان؛ ارقام همیشه لاتین در API (فارسی‌سازی فقط در UI)؛ خطاها: `{ "error": { "code": "RIDE_FULL", "message": "پیام فارسی" } , "requestId": "…" }`؛ صفحه‌بندی cursor: `?cursor=&limit=`؛ همه مسیرهای تغییردهنده نیازمند بررسی Origin + CSRF؛ `Idempotency-Key` روی POSTهای مهم.

| متد و مسیر | دسترسی | توضیح | خطاهای مهم |
|---|---|---|---|
| `POST /api/auth/otp/request` | عمومی | درخواست OTP | 400, 429 |
| `POST /api/auth/otp/verify` | عمومی | تأیید و ساخت نشست | 400, 401, 429 |
| `POST /api/auth/logout` · `…/logout-all` | کاربر | پایان نشست | — |
| `GET/PATCH /api/me` | کاربر | پروفایل خود | 400 |
| `GET /api/universities?q=` | عمومی | جستجوی دانشگاه | — |
| `POST /api/verification` · `GET /api/verification/status` | دانشجو | ارسال مدارک (presigned) و وضعیت | 409 (pending موجود) |
| `GET/POST /api/vehicles` · `PATCH/DELETE /api/vehicles/:id` | مالک | مدیریت خودرو | 404 برای غیرمالک |
| `GET /api/rides` | عمومی | جستجو (فیلتر/مرتب‌سازی سمت سرور) | 400 |
| `GET /api/rides/:id` | عمومی (داده طبق نقش) | جزئیات | 404 |
| `POST /api/rides` · `PATCH /api/rides/:id` | راننده | ساخت/ویرایش | 400, 422 |
| `POST /api/rides/:id/publish` · `/cancel` · `/complete` | مالک | چرخه حیات | 409 وضعیت نامعتبر |
| `POST/DELETE /api/rides/:id/save` | کاربر | ذخیره | — |
| `POST /api/rides/:id/requests` | دانشجوی تأییدشده | درخواست پیوستن | 409 تکراری/پر |
| `POST /api/requests/:id/accept` · `/reject` | راننده سفر | تصمیم اتمیک | 409 RIDE_FULL |
| `POST /api/requests/:id/withdraw` | مسافر | انصراف | — |
| `GET /api/dashboard` | کاربر | خلاصه فعالیت | — |
| `GET /api/conversations` · `GET/POST …/:id/messages` · `POST …/:id/read` | عضو | چت | 404 غیرعضو |
| `POST /api/realtime/token` | کاربر | توکن کانال خصوصی | — |
| `POST /api/groups` · `POST /api/groups/:id/join` · `…/members/:uid/accept` · `PATCH /api/groups/:id` | طبق نقش گروه | گروه تاکسی | 409 ظرفیت |
| `POST /api/rides/:id/reviews` | شرکت‌کننده پس از completed | نظر | 409 تکراری، 403 |
| `POST /api/reports` | کاربر | گزارش | — |
| `GET /api/notifications` · `POST …/read` | کاربر | اعلان‌ها | — |
| `GET/PATCH /api/admin/verifications…` | ناظر/ادمین | صف احراز | 404 برای غیرمجاز |
| `GET/PATCH /api/admin/reports…` · `users…` · `rides…` · `reviews…` | ناظر/ادمین | مدیریت | — |
| `GET/PUT /api/admin/universities…` · `settings` | ادمین | داده مرجع | — |
| `GET /api/admin/audit-logs` | ادمین | لاگ ممیزی | — |
| `GET /api/cron/*` | فقط Vercel Cron (secret) | پاک‌سازی/انقضا | 401 |

نمونه پاسخ سفر برای **مهمان** (حریم خصوصی): بدون `point_exact`، بدون شماره موبایل، نام راننده فقط نام کوچک، نظرات حداکثر ۳ مورد.
