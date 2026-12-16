import { sql } from "drizzle-orm";
import { bigint, bigserial, check, index, primaryKey, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, boolean } from "drizzle-orm/pg-core";

/**
 * طرح داده‌ی فاز ۲ (مطابق docs/phase-0/04-data-model.md). جداول سفر/چت/… در فازهای بعد اضافه می‌شوند.
 * ID ها uuid v7 هستند و در اپلیکیشن تولید می‌شوند. داده‌ی حساس (موبایل، شماره دانشجویی) رمزنگاری ستونی دارد
 * و برای جستجو فقط HMAC (شاخص کور) ذخیره می‌شود.
 */

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userRole = pgEnum("user_role", ["student", "moderator", "admin"]);
export const userStatus = pgEnum("user_status", ["active", "suspended", "deactivated"]);
export const verificationState = pgEnum("verification_state", ["not_submitted", "pending", "approved", "rejected", "needs_correction"]);
export const submissionStatus = pgEnum("submission_status", ["pending", "approved", "rejected", "needs_correction"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  phoneEnc: text("phone_enc").notNull(),
  phoneHash: text("phone_hash").notNull().unique(),
  role: userRole("role").notNull().default("student"),
  status: userStatus("status").notNull().default("active"),
  displayName: text("display_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  suspendedUntil: timestamp("suspended_until", { withTimezone: true }),
  suspendReason: text("suspend_reason"),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    userAgentHash: text("user_agent_hash").notNull(),
    ipHash: text("ip_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

export const otpChallenges = pgTable(
  "otp_challenges",
  {
    id: uuid("id").primaryKey(),
    phoneHash: text("phone_hash").notNull(),
    codeHmac: text("code_hmac").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    ipHash: text("ip_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("otp_phone_created_idx").on(t.phoneHash, t.createdAt)],
);

export const universities = pgTable("universities", {
  id: uuid("id").primaryKey(),
  nameFa: text("name_fa").notNull().unique(),
  city: text("city"),
  isActive: boolean("is_active").notNull().default(true),
});

export const studentProfiles = pgTable(
  "student_profiles",
  {
    userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    universityId: uuid("university_id").notNull().references(() => universities.id),
    fieldOfStudy: text("field_of_study").notNull(),
    studentNumberEnc: text("student_number_enc").notNull(),
    studentNumberHash: text("student_number_hash").notNull(),
    verificationState: verificationState("verification_state").notNull().default("not_submitted"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    // فاز ۱۹: همه اختیاری/تهی‌پذیر؛ حساب‌های قبلی بدون تغییر کار می‌کنند
    gender: text("gender"),
    nationalIdEnc: text("national_id_enc"),
    nationalIdHash: text("national_id_hash"),
  },
  (t) => [
    uniqueIndex("student_profiles_uni_number_uq").on(t.universityId, t.studentNumberHash),
    uniqueIndex("student_profiles_national_id_uq").on(t.nationalIdHash),
    check("student_profiles_gender_chk", sql`${t.gender} IS NULL OR ${t.gender} IN ('female','male')`),
  ],
);

export const verificationSubmissions = pgTable(
  "verification_submissions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    status: submissionStatus("status").notNull().default("pending"),
    reviewerId: uuid("reviewer_id").references(() => users.id),
    decisionReason: text("decision_reason"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    // حداکثر یک درخواست pending برای هر کاربر (پایه‌ی کنترل رقابت)
    uniqueIndex("verification_one_pending_uq").on(t.userId).where(sql`${t.status} = 'pending'`),
    index("verification_status_idx").on(t.status, t.submittedAt),
  ],
);

export const verificationDocuments = pgTable(
  "verification_documents",
  {
    id: uuid("id").primaryKey(),
    submissionId: uuid("submission_id").notNull().references(() => verificationSubmissions.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("student_card"),
    storageKey: text("storage_key").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
    purgeAfter: timestamp("purge_after", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_docs_submission_idx").on(t.submissionId), index("verification_docs_purge_idx").on(t.purgeAfter)],
);

export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: uuid("id").primaryKey(),
    actorId: uuid("actor_id").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    reason: text("reason"),
    ipHash: text("ip_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_actor_idx").on(t.actorId, t.createdAt), index("audit_target_idx").on(t.targetType, t.targetId)],
);

export const vehicleCategory = pgEnum("vehicle_category", ["sedan", "economy", "luxury"]);
export const vehicleStatus = pgEnum("vehicle_status", ["active", "disabled"]);
export const rideStatus = pgEnum("ride_status", ["draft", "published", "completed", "cancelled"]);

export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").primaryKey(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    makeModel: text("make_model").notNull(),
    year: integer("year").notNull(),
    color: text("color").notNull(),
    plateEnc: text("plate_enc").notNull(),
    plateLast2: text("plate_last2").notNull(),
    seatCapacity: integer("seat_capacity").notNull(),
    category: vehicleCategory("category").notNull(),
    status: vehicleStatus("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("vehicles_owner_idx").on(t.ownerId), check("vehicles_capacity_chk", sql`${t.seatCapacity} BETWEEN 1 AND 8`)],
);

export const rides = pgTable(
  "rides",
  {
    id: uuid("id").primaryKey(),
    driverId: uuid("driver_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
    originLabel: text("origin_label").notNull(),
    destLabel: text("dest_label").notNull(),
    pickupArea: text("pickup_area"),
    departureAt: timestamp("departure_at", { withTimezone: true }).notNull(),
    departureTz: text("departure_tz").notNull().default("Asia/Tehran"),
    seatsTotal: integer("seats_total").notNull(),
    seatsAvailable: integer("seats_available").notNull(),
    fareToman: integer("fare_toman").notNull(),
    notes: text("notes"),
    pickupDetails: text("pickup_details"),
    status: rideStatus("status").notNull().default("published"),
    cancelReason: text("cancel_reason"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // فاز ۱۹: ویژه‌ی بانوان (راننده‌ی خانم، فقط مسافر خانم) و علامت «اقتصادی» از طرف راننده
    womenOnly: boolean("women_only").notNull().default(false),
    isEconomy: boolean("is_economy").notNull().default(false),
  },
  (t) => [
    index("rides_status_departure_idx").on(t.status, t.departureAt),
    index("rides_driver_status_idx").on(t.driverId, t.status),
    check("rides_seats_chk", sql`${t.seatsAvailable} BETWEEN 0 AND ${t.seatsTotal} AND ${t.seatsTotal} BETWEEN 1 AND 7`),
    check("rides_fare_chk", sql`${t.fareToman} > 0`),
  ],
);

export const requestStatus = pgEnum("request_status", ["pending", "accepted", "rejected", "withdrawn", "cancelled", "expired"]);

export const rideRequests = pgTable(
  "ride_requests",
  {
    id: uuid("id").primaryKey(),
    rideId: uuid("ride_id").notNull().references(() => rides.id, { onDelete: "cascade" }),
    passengerId: uuid("passenger_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    seats: integer("seats").notNull().default(1),
    status: requestStatus("status").notNull().default("pending"),
    message: text("message"),
    lateCancel: boolean("late_cancel").notNull().default(false),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // فاز ۱۹: صندلی(های) انتخابی، شناسه‌ها با کاما (front,rear_left,…)؛ تهی = «هر صندلی»
    seatChoices: text("seat_choices"),
  },
  (t) => [
    // یک درخواست فعال برای هر (سفر، مسافر)
    uniqueIndex("ride_requests_active_uq").on(t.rideId, t.passengerId).where(sql`${t.status} IN ('pending','accepted')`),
    index("ride_requests_passenger_idx").on(t.passengerId, t.status),
    index("ride_requests_ride_idx").on(t.rideId, t.status),
    check("ride_requests_seats_chk", sql`${t.seats} BETWEEN 1 AND 7`),
  ],
);

export const rideParticipants = pgTable(
  "ride_participants",
  {
    rideId: uuid("ride_id").notNull().references(() => rides.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    seats: integer("seats").notNull(),
    status: text("status").notNull().default("confirmed"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.rideId, t.userId] })],
);

export const savedRides = pgTable(
  "saved_rides",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    rideId: uuid("ride_id").notNull().references(() => rides.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.rideId] })],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    data: jsonb("data").$type<Record<string, string>>().notNull().default({}),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_created_idx").on(t.userId, t.createdAt), index("notifications_user_unread_idx").on(t.userId).where(sql`${t.readAt} IS NULL`)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey(),
    kind: text("kind").notNull(),
    targetId: uuid("target_id").notNull(),
    senderId: uuid("sender_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    seq: bigserial("seq", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("messages_target_seq_idx").on(t.kind, t.targetId, t.seq), uniqueIndex("messages_seq_uq").on(t.seq), check("messages_body_len", sql`char_length(${t.body}) BETWEEN 1 AND 1000`)],
);

export const chatReads = pgTable(
  "chat_reads",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    targetId: uuid("target_id").notNull(),
    lastReadSeq: bigint("last_read_seq", { mode: "number" }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.targetId] })],
);

export const groupStatus = pgEnum("group_status", ["open", "ready", "ordered", "completed", "cancelled"]);
export const groupMemberStatus = pgEnum("group_member_status", ["requested", "confirmed", "left", "rejected"]);

export const sharedRideGroups = pgTable(
  "shared_ride_groups",
  {
    id: uuid("id").primaryKey(),
    creatorId: uuid("creator_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    originLabel: text("origin_label").notNull(),
    destLabel: text("dest_label").notNull(),
    departureAt: timestamp("departure_at", { withTimezone: true }).notNull(),
    targetSize: integer("target_size").notNull(),
    status: groupStatus("status").notNull().default("open"),
    finalFareToman: integer("final_fare_toman"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("groups_target_size", sql`${t.targetSize} BETWEEN 2 AND 4`), index("groups_open_idx").on(t.status, t.departureAt), index("groups_creator_idx").on(t.creatorId)],
);

export const sharedRideGroupMembers = pgTable(
  "shared_ride_group_members",
  {
    groupId: uuid("group_id").notNull().references(() => sharedRideGroups.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    status: groupMemberStatus("status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index("group_members_user_idx").on(t.userId, t.status)],
);

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey(),
    rideId: uuid("ride_id").notNull().references(() => rides.id, { onDelete: "cascade" }),
    reviewerId: uuid("reviewer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    revieweeId: uuid("reviewee_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    status: text("status").notNull().default("visible"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("reviews_rating", sql`${t.rating} BETWEEN 1 AND 5`),
    check("reviews_self", sql`${t.reviewerId} <> ${t.revieweeId}`),
    uniqueIndex("reviews_unique_uq").on(t.rideId, t.reviewerId, t.revieweeId),
    index("reviews_about_idx").on(t.revieweeId, t.status, t.createdAt),
  ],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey(),
    reporterId: uuid("reporter_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    status: text("status").notNull().default("open"),
    moderatorId: uuid("moderator_id"),
    moderatorNotes: text("moderator_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("reports_open_dup_uq").on(t.reporterId, t.targetType, t.targetId).where(sql`${t.status} IN ('open','in_review')`),
    index("reports_status_idx").on(t.status, t.createdAt),
  ],
);

/** لینک اشتراک سفر برای نزدیکان؛ فقط هش توکن (sha256) ذخیره می‌شود */
export const rideShares = pgTable(
  "ride_shares",
  {
    id: uuid("id").primaryKey(),
    rideId: uuid("ride_id").notNull().references(() => rides.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("ride_shares_token_uq").on(t.tokenHash), index("ride_shares_ride_user_idx").on(t.rideId, t.userId), index("ride_shares_expires_idx").on(t.expiresAt)],
);

/** زمان‌بندی حذف حساب؛ ردیف پس از حذف/لغو پاک می‌شود */
export const accountDeletions = pgTable(
  "account_deletions",
  {
    userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("account_deletions_scheduled_idx").on(t.scheduledAt)],
);
