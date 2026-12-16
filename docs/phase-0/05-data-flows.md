# ۰۵ — جریان‌های داده و تراکنشی

## ۱) OTP و ورود

```mermaid
sequenceDiagram
  autonumber
  participant U as کاربر
  participant C as کلاینت
  participant S as سرور
  participant R as Redis (rate-limit)
  participant D as Postgres
  participant P as SmsProvider

  U->>C: شماره موبایل
  C->>S: POST /api/auth/otp/request
  S->>S: نرمال‌سازی ارقام و شماره (+98 9…)
  S->>R: بررسی محدودیت شماره/IP و cooldown ۶۰ث
  alt محدود شده
    S-->>C: 429 (پیام عمومی)
  else مجاز
    S->>D: ابطال چالش قبلی، ساخت چالش (HMAC کد، انقضا ۲ دقیقه)
    S->>P: ارسال پیامک (production: provider واقعی)
    Note over S,P: حالت mock فقط در APP_ENV=local/test؛<br/>در production راه‌اندازی سرور رد می‌شود
    S-->>C: 202 (همیشه پاسخ یکسان؛ بدون افشای وجود حساب)
  end
  U->>C: کد ۶ رقمی
  C->>S: POST /api/auth/otp/verify
  S->>D: چالش معتبر؟ attempts<5؟ مقایسه زمان‌ثابت HMAC
  S->>D: consumed_at (یک‌بارمصرف)، ساخت/یافتن user
  S->>D: ساخت session (توکن تصادفی؛ فقط hash ذخیره)
  S-->>C: Set-Cookie __Host-session (HttpOnly, Secure, SameSite=Lax)
  C->>U: کاربر جدید؟ ← onboarding
```

## ۲) ساخت و انتشار سفر

```mermaid
sequenceDiagram
  autonumber
  participant C as کلاینت (wizard ۳ مرحله‌ای)
  participant S as سرور
  participant D as Postgres
  C->>S: POST /api/rides (Idempotency-Key، تاریخ جلالی→ISO در مرز)
  S->>S: auth + نقش راننده + Zod
  S->>D: BEGIN
  S->>D: خودرو متعلق به کاربر و active؟
  S->>S: زمان آینده؟ ظرفیت ≤ ظرفیت خودرو−۱؟ قیمت در بازه تنظیمات؟
  S->>D: INSERT rides + ride_stops (+ route)
  S->>D: COMMIT (یا ROLLBACK؛ هیچ سفر نیمه‌کاره‌ای نمی‌ماند)
  S-->>C: 201 + سفر معتبر (قیمت/ظرفیت از سرور)
```

## ۳) درخواست و تأیید (ضد overbooking)

```mermaid
sequenceDiagram
  autonumber
  participant P as مسافر
  participant S as سرور
  participant D as Postgres
  participant Dr as راننده
  P->>S: POST /api/rides/:id/requests
  S->>D: INSERT ride_requests (unique جزئی جلوی تکرار فعال را می‌گیرد)
  S->>D: notification برای راننده
  Dr->>S: POST /api/requests/:id/accept
  S->>D: BEGIN
  S->>D: SELECT ride FOR UPDATE (مالکیت راننده، status=published)
  S->>D: SELECT request FOR UPDATE (pending و متعلق به همین سفر)
  S->>D: UPDATE rides SET seats_available = seats_available - :n<br/>WHERE id=:id AND seats_available >= :n  (0 ردیف ⇒ 409)
  S->>D: UPDATE request→accepted؛ INSERT ride_participants
  S->>D: عضو conversation (اگر نبود)
  S->>D: COMMIT
  S->>D: notification برای مسافر (بعد از commit)
  S-->>Dr: وضعیت معتبر جدید
```

**لغو/انصراف:** `UPDATE ... WHERE status='accepted'` سپس `seats_available + n` در **همان تراکنش**؛ اگر ردیف تغییر نکرد (تکرار درخواست) ظرفیت دوباره اضافه نمی‌شود (idempotent). مسافر پس از ۲ ساعت مانده به حرکت: «لغو دیرهنگام» ثبت می‌شود.

**اتمام:** فقط راننده، پس از `departure_at`، سفر را `completed` می‌کند (یا کرون ۲۴ ساعت پس از حرکت اگر لغو نشده). پس از آن پنجره نظر ۱۴ روزه.

## ۴) پیام‌رسانی

```mermaid
sequenceDiagram
  autonumber
  participant A as فرستنده
  participant S as سرور
  participant D as Postgres
  participant RT as RealtimeProvider
  participant B as گیرنده
  A->>S: POST /api/conversations/:id/messages
  S->>D: عضو conversation؟ بلاک نشده؟ سقف ۵ پیام قبل از پاسخ؟ rate-limit؟
  S->>D: INSERT message
  S->>RT: publish(channel خصوصی، {messageId})
  RT-->>B: رویداد
  B->>S: GET messages?after=…  (احراز مجدد)
  B->>S: POST …/read (last_read_message_id)
  Note over B,S: اگر RT قطع باشد: polling ۸ ثانیه‌ای
```

## ۵) گروه تاکسی اینترنتی

```mermaid
sequenceDiagram
  autonumber
  participant Cr as سازنده
  participant M as عضو
  participant S as سرور
  participant D as Postgres
  Cr->>S: POST /api/groups (مبدأ، مقصد، زمان، target_size 2..4)
  M->>S: POST /api/groups/:id/join
  S->>D: member = requested
  Cr->>S: POST /api/groups/:id/members/:uid/accept
  S->>D: BEGIN؛ SELECT group FOR UPDATE
  S->>D: confirmed < target_size ؟ وگرنه 409
  S->>D: member→confirmed؛ COMMIT
  Cr->>S: PATCH status=ready → ordered (سفارش را خود سازنده بیرونی ثبت کرده)
  Cr->>S: PATCH status=completed + final_fare_toman
  S->>D: share = ceil(final / confirmed_count) ← فقط نمایش
```
> اپ سفارش تاکسی ثبت یا پرداخت نمی‌کند؛ این توضیح در UI گروه نمایش داده می‌شود.
