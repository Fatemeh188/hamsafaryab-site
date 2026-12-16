# ۰۴ — مدل داده

قراردادها: کلید اصلی `uuid` (v7)؛ زمان‌ها `timestamptz` (UTC)؛ پول `integer` تومان؛ مختصات `geography(Point,4326)`؛ هر جدول `created_at`، در صورت نیاز `updated_at`. محدودیت‌های DB علاوه بر اعتبارسنجی اپ اعمال می‌شوند.

## نمودار ER

```mermaid
erDiagram
  users ||--o| student_profiles : has
  universities ||--o{ student_profiles : "belongs to"
  users ||--o{ verification_submissions : submits
  verification_submissions ||--o{ verification_documents : contains
  users ||--o{ vehicles : owns
  users ||--o{ rides : drives
  vehicles ||--o{ rides : used_in
  rides ||--o{ ride_stops : has
  rides ||--o{ ride_requests : receives
  users ||--o{ ride_requests : makes
  rides ||--o{ ride_participants : confirms
  users ||--o{ ride_participants : joins
  users ||--o{ saved_rides : saves
  rides ||--o{ saved_rides : saved
  users ||--o{ shared_ride_groups : creates
  shared_ride_groups ||--o{ shared_ride_group_members : has
  users ||--o{ shared_ride_group_members : joins
  conversations ||--o{ conversation_members : has
  users ||--o{ conversation_members : in
  conversations ||--o{ messages : holds
  users ||--o{ messages : sends
  rides ||--o{ reviews : about
  users ||--o{ reviews : writes
  users ||--o{ reports : files
  users ||--o{ notifications : receives
  users ||--o{ sessions : has
  users ||--o{ admin_audit_logs : acts
  otp_challenges }o--|| users : "phone lookup (optional)"
  platform_settings ||--o{ admin_audit_logs : "changes logged"
```

## جداول

### users
هدف: حساب. فیلدها: `id`, `phone_e164` (**unique**، رمزنگاری ستونی + `phone_hash` برای جستجو)، `role` (`student|moderator|admin`), `status` (`active|suspended|deactivated`), `display_name`, `avatar_url`, `last_seen_at`, `suspended_until`, `suspend_reason`. حساس: شماره موبایل. ایندکس: `unique(phone_hash)`.

### student_profiles
`user_id` (PK/FK)، `university_id` FK، `field_of_study`، `student_number_enc` (رمزنگاری)، `verification_state` (`not_submitted|pending|approved|rejected|revoked`)، `verified_at`. unique(`university_id`, `student_number_hash`) برای جلوگیری از تکرار حساب.

### universities
`id`, `name_fa`, `city`, `is_active`, `search_vector`. ایندکس GIN جستجو. فقط ادمین ویرایش می‌کند.

### verification_submissions / verification_documents
Submission: `id`, `user_id`, `status` (`pending|approved|rejected|needs_correction`), `reviewer_id`, `decision_reason`, `submitted_at`, `reviewed_at`. Document: `id`, `submission_id`, `kind` (`student_card`), `storage_key` (کلید خصوصی، **نه URL**)، `mime`, `size`, `sha256`, `purge_after`. unique جزئی: فقط یک submission در وضعیت `pending` برای هر کاربر.

### vehicles
`id`, `owner_id`, `make_model`, `year`, `color`, `plate_enc` (رمزنگاری) + `plate_last2` (نمایش), `seat_capacity` (CHECK ۱..۸), `category` (`sedan|economy|luxury`), `photo_url?`, `status` (`active|disabled`). ایندکس `(owner_id)`.

### rides
`id`, `driver_id`, `vehicle_id`, `origin_label`, `dest_label`, `origin_point`, `dest_point` (geography)، `route_geometry` (LineString، اختیاری)، `departure_at` (UTC)، `departure_tz` (پیش‌فرض Asia/Tehran)، `seats_total`، `seats_available`، `fare_toman`، `notes`، `status` (`draft|published|completed|cancelled`)، `cancel_reason`, `completed_at`.
- CHECK: `seats_available BETWEEN 0 AND seats_total` ، `fare_toman > 0` ، `seats_total ≤ vehicle capacity - 1` (در سرویس نیز).
- ایندکس: `(status, departure_at)`, GiST روی `origin_point`, `dest_point`, `(driver_id, status)`.
- «پر بودن» مشتق است (`seats_available=0`)، ستون جدا ندارد.

### ride_stops
`id`, `ride_id`, `kind` (`pickup|dropoff`), `label_public` (محله)، `point_exact` (geography؛ فقط شرکت‌کنندگان)، `order_index`. unique(`ride_id`, `kind`, `order_index`).

### ride_requests
`id`, `ride_id`, `passenger_id`, `seats` (پیش‌فرض ۱), `status` (`pending|accepted|rejected|withdrawn|cancelled|expired`), `message`, `decided_at`, `expires_at`.
**unique جزئی:** `(ride_id, passenger_id) WHERE status IN ('pending','accepted')` ← جلوگیری از درخواست فعال تکراری.

### ride_participants
`ride_id`, `user_id`, `seats`, `status` (`confirmed|left|removed`), `joined_at`. PK `(ride_id,user_id)`. تنها ردیف‌های `confirmed` ظرفیت را اشغال می‌کنند.

### shared_ride_groups / shared_ride_group_members
Group: `id`, `creator_id`, مبدأ/مقصد (labels + points)، `departure_at`, `target_size` (CHECK ۲..۴)، `status` (`open|ready|ordered|completed|cancelled`)، `final_fare_toman?`, `notes`. Member: `group_id`, `user_id`, `status` (`requested|confirmed|left|rejected`)، `share_toman?`. محدودیت: تعداد اعضای `confirmed` ≤ `target_size` (با قفل ردیف گروه). unique `(group_id,user_id)`.

### conversations / conversation_members / messages
Conversation: `id`, `kind` (`direct|ride|group`), `ride_id?`, `group_id?`, `created_at`. Member: `conversation_id`, `user_id`, `last_read_message_id`, `muted`, `blocked_by_me`. Message: `id`, `conversation_id`, `sender_id`, `body` (≤۲۰۰۰ نویسه، متن ساده)، `created_at`, `deleted_at`. ایندکس `(conversation_id, id DESC)`. unique جزئی `direct` بر اساس جفت کاربر + ride.

### saved_rides
PK `(user_id, ride_id)`.

### reviews
`id`, `ride_id`, `reviewer_id`, `reviewee_id`, `rating` (CHECK ۱..۵)، `aspects` (JSON محدود: رفتار/تعهد زمانی/کیفیت)، `comment` (≤۵۰۰)، `status` (`visible|hidden`)، `created_at`. **unique** `(ride_id, reviewer_id, reviewee_id)`. میانگین‌ها: جدول/ویوی کش `user_rating_aggregates` که سمت سرور محاسبه می‌شود.

### reports
`id`, `reporter_id`, `target_type` (`user|ride|message|review`), `target_id`, `category`, `description`, `status` (`open|in_review|resolved|dismissed`), `moderator_id`, `moderator_notes`, `resolution`, تاریخچه در `report_events`.

### notifications
`id`, `user_id`, `type`, `payload` (JSON حداقلی، بدون PII دیگران)، `read_at`, `created_at`. ایندکس `(user_id, read_at, created_at DESC)`.

### otp_challenges
`id`, `phone_hash`, `code_hmac`, `expires_at`, `attempts`, `consumed_at`, `ip_hash`, `created_at`. فقط HMAC ذخیره می‌شود؛ پاک‌سازی روزانه. ایندکس `(phone_hash, created_at)`.

### sessions
`id`, `user_id`, `token_hash` (SHA-256 توکن ۲۵۶ بیتی)، `user_agent_hash`, `ip_hash`, `created_at`, `last_used_at`, `expires_at`, `revoked_at`. چند دستگاه مجاز؛ «خروج از همه دستگاه‌ها» ممکن.

### admin_audit_logs
`id`, `actor_id`, `action`, `target_type`, `target_id`, `before`, `after`, `reason`, `ip_hash`, `created_at`. فقط insert (بدون update/delete در سطح نقش DB).

### platform_settings
`key` PK, `value` JSON, `updated_by`, `updated_at` (مثلاً سقف/کف قیمت، Δ زمانی تطبیق، سقف پیام قبل از پاسخ).

## ماشین‌های وضعیت

```mermaid
stateDiagram-v2
  direction LR
  [*] --> draft
  draft --> published: انتشار (اعتبارسنجی کامل)
  published --> cancelled: لغو توسط راننده
  published --> completed: اتمام (راننده، پس از زمان حرکت)
  draft --> cancelled
  completed --> [*]
  cancelled --> [*]
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> pending
  pending --> accepted: تأیید راننده (تراکنش + ظرفیت)
  pending --> rejected: رد راننده
  pending --> withdrawn: انصراف مسافر
  pending --> expired: انقضا (کرون)
  accepted --> cancelled: لغو (مسافر ≥۲ساعت قبل / راننده)
  accepted --> [*]
```

```mermaid
stateDiagram-v2
  direction LR
  [*] --> open
  open --> ready: اعضا کامل شد
  ready --> ordered: سفارش بیرونی ثبت شد (اعلام سازنده)
  ordered --> completed
  open --> cancelled
  ready --> cancelled
  ordered --> cancelled
```

## استراتژی مایگریشن
`drizzle-kit generate` → فایل SQL در مخزن (review در PR) → `drizzle-kit migrate` در مرحله deploy **فقط** روی محیط مربوطه. مایگریشن‌ها «expand → migrate → contract» و سازگار با نسخه قبلی کد (برای rollback). SQL خام برای CHECK، ایندکس جزئی و PostGIS در همان فایل‌ها.

## نگهداری داده (پیش‌فرض)
OTP: ۱ روز · مدارک: ۳۰ روز پس از تصمیم · پیام‌ها: ۱۲ ماه · اعلان‌ها: ۶ ماه · لاگ ممیزی: ۲۴ ماه · نشست منقضی: ۳۰ روز. حذف حساب: ناشناس‌سازی (نام، موبایل، عکس) با حفظ ارجاعات ممیزی.
