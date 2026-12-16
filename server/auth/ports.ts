/** رابط‌های ذخیره‌سازی (پورت‌ها). پیاده‌سازی واقعی: server/db/store.ts (Drizzle)؛ تست: server/db/memory-store.ts */

export type Role = "student" | "moderator" | "admin";
export type UserStatus = "active" | "suspended" | "deactivated";
export type VerificationState = "not_submitted" | "pending" | "approved" | "rejected" | "needs_correction";
export type SubmissionStatus = "pending" | "approved" | "rejected" | "needs_correction";

export interface UserRecord {
  id: string;
  phoneHash: string;
  phoneEnc: string;
  role: Role;
  status: UserStatus;
  displayName: string | null;
  createdAt: Date;
  suspendedUntil: Date | null;
}

export interface OtpChallengeRecord {
  id: string;
  phoneHash: string;
  codeHmac: string;
  expiresAt: Date;
  attempts: number;
  consumedAt: Date | null;
  ipHash: string;
  createdAt: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  userAgentHash: string;
  ipHash: string;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface UniversityRecord {
  id: string;
  nameFa: string;
  city: string | null;
  isActive: boolean;
}

export interface ProfileRecord {
  userId: string;
  universityId: string;
  fieldOfStudy: string;
  studentNumberEnc: string;
  studentNumberHash: string;
  verificationState: VerificationState;
  verifiedAt: Date | null;
  /** خوداظهاری و اختیاری؛ فقط برای سفرهای «ویژه بانوان» استفاده می‌شود */
  gender?: "female" | "male" | null;
  /** کد ملی رمزنگاری‌شده + هش یکتایی (هرگز متن ساده ذخیره یا نمایش داده نمی‌شود) */
  nationalIdEnc?: string | null;
  nationalIdHash?: string | null;
}

export interface SubmissionRecord {
  id: string;
  userId: string;
  status: SubmissionStatus;
  reviewerId: string | null;
  decisionReason: string | null;
  submittedAt: Date;
  reviewedAt: Date | null;
}

export interface DocumentRecord {
  id: string;
  submissionId: string;
  kind: "student_card";
  storageKey: string;
  mime: string;
  size: number;
  sha256: string;
  purgeAfter: Date | null;
  createdAt: Date;
}

export interface AuditEntry {
  id: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  ipHash?: string | null;
  createdAt: Date;
}

export class PendingExistsError extends Error {
  constructor() {
    super("درخواست احراز در حال بررسی وجود دارد");
    this.name = "PendingExistsError";
  }
}
export class StudentNumberTakenError extends Error {
  constructor() {
    super("شماره دانشجویی تکراری است");
    this.name = "StudentNumberTakenError";
  }
}

export class NationalIdTakenError extends Error {
  constructor() {
    super("کد ملی تکراری است");
    this.name = "NationalIdTakenError";
  }
}

export interface AuthStore {
  findUserByPhoneHash(phoneHash: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  /** اگر هم‌زمان کاربر دیگری با همین phoneHash ساخته شد، همان را برمی‌گرداند (idempotent) */
  createUser(u: Omit<UserRecord, "createdAt">): Promise<UserRecord>;
  setUserDisplayName(userId: string, name: string): Promise<void>;
  setUserRole(userId: string, role: Role): Promise<void>;

  invalidateOtpChallenges(phoneHash: string): Promise<void>;
  createOtpChallenge(c: OtpChallengeRecord): Promise<void>;
  getLatestOtpChallenge(phoneHash: string): Promise<OtpChallengeRecord | null>;
  /** افزایش اتمیک تعداد تلاش؛ مقدار جدید را برمی‌گرداند */
  incrementOtpAttempts(id: string): Promise<number>;
  /** مصرف اتمیک: فقط اگر هنوز مصرف نشده باشد true */
  consumeOtpChallenge(id: string, now: Date): Promise<boolean>;

  createSession(s: SessionRecord): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  touchSession(id: string, lastUsedAt: Date, expiresAt: Date): Promise<void>;
  revokeSession(id: string, now: Date): Promise<void>;
  revokeAllSessions(userId: string, now: Date): Promise<void>;
}

export interface UniversityStore {
  listUniversities(query: string | undefined, limit: number): Promise<UniversityRecord[]>;
  getUniversity(id: string): Promise<UniversityRecord | null>;
  upsertUniversities(items: Array<{ id: string; nameFa: string; city: string | null }>): Promise<number>;
}

export interface ProfileStore {
  getProfile(userId: string): Promise<ProfileRecord | null>;
  /** در تکراری‌بودن (universityId, studentNumberHash) برای کاربر دیگر StudentNumberTakenError پرتاب می‌کند */
  upsertProfile(p: ProfileRecord): Promise<void>;
  setProfileVerification(userId: string, state: VerificationState, verifiedAt: Date | null): Promise<void>;
}

export interface VerificationStore {
  /** اتمیک؛ اگر کاربر درخواست pending دارد PendingExistsError (ایندکس یکتای جزئی) */
  createSubmission(sub: SubmissionRecord, docs: DocumentRecord[]): Promise<void>;
  getSubmission(id: string): Promise<SubmissionRecord | null>;
  getLatestSubmission(userId: string): Promise<SubmissionRecord | null>;
  listPendingSubmissions(limit: number): Promise<SubmissionRecord[]>;
  getDocumentsForSubmission(submissionId: string): Promise<DocumentRecord[]>;
  getDocument(id: string): Promise<DocumentRecord | null>;
  /** فقط اگر وضعیت هنوز pending باشد تغییر می‌دهد و رکورد جدید را برمی‌گرداند؛ وگرنه null */
  decideSubmission(id: string, d: { status: Exclude<SubmissionStatus, "pending">; reviewerId: string; reason: string | null; reviewedAt: Date }): Promise<SubmissionRecord | null>;
  setDocumentsPurgeAfter(submissionId: string, purgeAfter: Date): Promise<void>;
  listPurgeableDocuments(now: Date, limit: number): Promise<DocumentRecord[]>;
  deleteDocuments(ids: string[]): Promise<void>;
}

export interface AuditStore {
  appendAudit(e: AuditEntry): Promise<void>;
}

export interface MaintenanceStore {
  deleteOtpChallengesBefore(date: Date): Promise<number>;
  deleteSessionsExpiredBefore(date: Date): Promise<number>;
}

export type VehicleCategory = "sedan" | "economy" | "luxury";
export type VehicleStatus = "active" | "disabled";

export interface VehicleRecord {
  id: string;
  ownerId: string;
  makeModel: string;
  /** سال ساخت (شمسی) */
  year: number;
  color: string;
  plateEnc: string;
  /** دو رقم کد ایران پلاک — تنها بخشی از پلاک که در نمای عمومی دیده می‌شود */
  plateLast2: string;
  seatCapacity: number;
  category: VehicleCategory;
  status: VehicleStatus;
  createdAt: Date;
}

export type RideStatus = "draft" | "published" | "completed" | "cancelled";

export interface RideRecord {
  id: string;
  driverId: string;
  vehicleId: string;
  originLabel: string;
  destLabel: string;
  pickupArea: string | null;
  departureAt: Date;
  departureTz: string;
  seatsTotal: number;
  seatsAvailable: number;
  fareToman: number;
  notes: string | null;
  /** توضیح دقیق محل سوار شدن؛ فقط راننده و مسافران تأییدشده (D-06) */
  pickupDetails: string | null;
  status: RideStatus;
  cancelReason: string | null;
  completedAt: Date | null;
  createdAt: Date;
  /** فقط مسافر خانم؛ فقط راننده‌ی خانم می‌تواند بگذارد */
  womenOnly?: boolean;
  /** علامت «اقتصادی» که راننده می‌زند */
  isEconomy?: boolean;
}

export type CreateRideOutcome = { ok: true } | { ok: false; code: "OVERLAP" | "TOO_MANY_ACTIVE" };

export interface VehicleStore {
  /** اتمیک: اگر مالک از سقف خودروهای فعال گذشته باشد false */
  createVehicleLimited(v: VehicleRecord, maxActive: number): Promise<boolean>;
  listVehicles(ownerId: string): Promise<VehicleRecord[]>;
  getVehicle(id: string): Promise<VehicleRecord | null>;
  updateVehicle(id: string, patch: Partial<Pick<VehicleRecord, "makeModel" | "year" | "color" | "plateEnc" | "plateLast2" | "seatCapacity" | "category" | "status">>): Promise<void>;
  countUpcomingRidesForVehicle(vehicleId: string, now: Date): Promise<number>;
}

export interface RideStore {
  /**
   * اتمیک (قفل به‌ازای راننده): سقف سفرهای فعال و هم‌پوشانی زمانی (|اختلاف| < minGapMs) را بررسی و سپس درج می‌کند.
   */
  createRideChecked(r: RideRecord, rules: { minGapMs: number; maxActive: number; now: Date }): Promise<CreateRideOutcome>;
  getRide(id: string): Promise<RideRecord | null>;
  listRidesByDriver(driverId: string, limit: number): Promise<RideRecord[]>;
  /** فقط اگر وضعیت فعلی در `from` باشد (و صندلی‌ها دست‌نخورده برای ویرایش) تغییر می‌دهد؛ وگرنه null */
  transitionRide(id: string, from: RideStatus[], patch: Partial<Pick<RideRecord, "status" | "cancelReason" | "completedAt">>): Promise<RideRecord | null>;
  updateRideDetails(id: string, patch: { fareToman?: number; notes?: string | null; pickupArea?: string | null; pickupDetails?: string | null; seatsTotal?: number }): Promise<RideRecord | null>;
}

export type RequestStatus = "pending" | "accepted" | "rejected" | "withdrawn" | "cancelled" | "expired";

export interface RideRequestRecord {
  id: string;
  rideId: string;
  passengerId: string;
  seats: number;
  status: RequestStatus;
  message: string | null;
  /** انصراف کمتر از ۲ ساعت مانده به حرکت (بدون جریمه؛ فقط ثبت) */
  lateCancel: boolean;
  decidedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  /** شناسه‌های صندلی با کاما؛ تهی = هر صندلی */
  seatChoices?: string | null;
}

export interface ParticipantRecord {
  rideId: string;
  userId: string;
  seats: number;
  status: "confirmed" | "left" | "removed";
  joinedAt: Date;
}

export interface RideSearchFilters {
  origin?: string;
  dest?: string;
  /** بازه‌ی [from, to) برای زمان حرکت (UTC) */
  from?: Date;
  to?: Date;
  minFare?: number;
  maxFare?: number;
  minSeats: number;
  category?: VehicleCategory;
  sort: "soonest" | "cheapest" | "priciest";
}

export interface RideSearchRow {
  ride: RideRecord;
  vehicle: VehicleRecord | null;
  driverName: string | null;
}

export type AcceptOutcome =
  | { ok: true; request: RideRequestRecord }
  | { ok: false; code: "NOT_FOUND" | "ALREADY_DECIDED" | "RIDE_FULL" | "RIDE_CLOSED" };

export interface SearchStore {
  /** فقط سفرهای published آینده‌ی رانندگان فعال؛ فیلترها و مرتب‌سازی سمت پایگاه‌داده */
  searchRides(f: RideSearchFilters, now: Date, offset: number, limit: number): Promise<{ rows: RideSearchRow[]; total: number }>;
  saveRide(userId: string, rideId: string, at: Date): Promise<void>;
  unsaveRide(userId: string, rideId: string): Promise<void>;
  isRideSaved(userId: string, rideId: string): Promise<boolean>;
  listSavedRideIds(userId: string, limit: number): Promise<string[]>;
}

export interface RequestStore {
  /** اتمیک: درخواست فعال تکراری ⇒ DUPLICATE؛ سقف درخواست‌های در انتظار ⇒ TOO_MANY_PENDING */
  createRequest(r: RideRequestRecord, rules: { maxPending: number; now: Date }): Promise<{ ok: true } | { ok: false; code: "DUPLICATE" | "TOO_MANY_PENDING" }>;
  getRequest(id: string): Promise<RideRequestRecord | null>;
  getActiveRequest(rideId: string, passengerId: string): Promise<RideRequestRecord | null>;
  listRequestsForRide(rideId: string): Promise<RideRequestRecord[]>;
  listRequestsByPassenger(passengerId: string, limit: number): Promise<RideRequestRecord[]>;
  /** درخواست‌های pending (و منقضی‌نشده) برای سفرهای این راننده */
  listPendingRequestsForDriver(driverId: string, now: Date, limit: number): Promise<RideRequestRecord[]>;
  /** اتمیک: صندلی را کم می‌کند، درخواست را accepted و مشارکت را ثبت می‌کند؛ هرگز بیش از ظرفیت */
  acceptRequest(id: string, now: Date): Promise<AcceptOutcome>;
  /** تغییر وضعیت درخواست pending (رد/انصراف قبل از تأیید) */
  decidePending(id: string, to: "rejected" | "withdrawn", now: Date): Promise<RideRequestRecord | null>;
  /** انصراف مسافر تأییدشده: صندلی آزاد می‌شود */
  withdrawAccepted(id: string, passengerId: string, lateCancel: boolean, now: Date): Promise<RideRequestRecord | null>;
  /** راننده مسافر تأییدشده را برمی‌دارد: وضعیت «rejected»، شرکت‌کننده «removed»، صندلی‌ها آزاد (اتمیک) */
  removeAccepted(id: string, now: Date): Promise<RideRequestRecord | null>;
  /** لغو سفر: همه‌ی درخواست‌های فعال cancelled و مشارکت‌ها removed */
  cancelRequestsForRide(rideId: string, now: Date): Promise<number>;
  expirePendingBefore(now: Date): Promise<number>;
  getParticipant(rideId: string, userId: string): Promise<ParticipantRecord | null>;
  listParticipants(rideId: string): Promise<ParticipantRecord[]>;
}

export type NotificationKind = "request_received" | "request_accepted" | "request_rejected" | "request_withdrawn" | "request_removed" | "ride_cancelled" | "verification_approved" | "verification_rejected" | "verification_needs_correction" | "group_join_request" | "group_accepted" | "group_rejected" | "group_cancelled" | "review_received" | "report_resolved" | "account_deletion_cancelled";

export interface NotificationRecord {
  id: string;
  userId: string;
  kind: NotificationKind;
  /** فقط مقادیر کوتاه و ایمن (برچسب مسیر، نام کوچک، شناسه‌ها)؛ متن نهایی هنگام نمایش ساخته می‌شود */
  data: Record<string, string>;
  readAt: Date | null;
  createdAt: Date;
}

export interface NotificationStore {
  createNotification(n: NotificationRecord): Promise<void>;
  listNotifications(userId: string, limit: number): Promise<NotificationRecord[]>;
  countUnreadNotifications(userId: string): Promise<number>;
  /** ids = null ⇒ همه‌ی خوانده‌نشده‌های همین کاربر؛ فقط ردیف‌های خود کاربر تغییر می‌کند */
  markNotificationsRead(userId: string, ids: string[] | null, now: Date): Promise<number>;
  deleteReadNotificationsBefore(date: Date): Promise<number>;
}

export type Store = AuthStore & UniversityStore & ProfileStore & VerificationStore & AuditStore & MaintenanceStore & VehicleStore & RideStore & SearchStore & RequestStore & NotificationStore & ChatStore & GroupStore & ModerationStore & ShareStore & AccountStore & StatsStore;

export type ChatKind = "ride" | "group";

export interface MessageRecord {
  id: string;
  kind: ChatKind;
  /** شناسه‌ی سفر یا گروه */
  targetId: string;
  senderId: string;
  body: string;
  /** شماره‌ی افزایشی سراسری؛ مرجع ترتیب و نشانگر «خوانده‌شده» (store تعیین می‌کند) */
  seq: number;
  createdAt: Date;
}

/**
 * پیام‌ها. عضویت در گفتگو در جدولی جدا نگهداری نمی‌شود؛ از روی داده‌ی اصلی محاسبه می‌شود
 * (راننده + مشارکت‌کنندگان تأییدشده / اعضای تأییدشده‌ی گروه) تا هرگز با آن ناهمگام نشود.
 */
export interface ChatStore {
  /** `seq` را store می‌دهد */
  createMessage(m: Omit<MessageRecord, "seq">): Promise<MessageRecord>;
  /** afterSeq: پیام‌های جدیدتر (صعودی)؛ beforeSeq: قدیمی‌تر (نزولی→ صعودی برگردانده می‌شود)؛ هیچ‌کدام: آخرین‌ها */
  listMessages(kind: ChatKind, targetId: string, o: { afterSeq?: number; beforeSeq?: number; limit: number }): Promise<MessageRecord[]>;
  latestMessage(kind: ChatKind, targetId: string): Promise<MessageRecord | null>;
  getReadSeq(userId: string, kind: ChatKind, targetId: string): Promise<number>;
  /** فقط افزایشی (max) */
  setReadSeq(userId: string, kind: ChatKind, targetId: string, seq: number): Promise<void>;
  /** پیام‌های دیگران با seq بزرگ‌تر از readSeq */
  countUnreadMessages(userId: string, kind: ChatKind, targetId: string): Promise<number>;
  deleteMessagesBefore(date: Date): Promise<number>;
}

export type GroupStatus = "open" | "ready" | "ordered" | "completed" | "cancelled";
export type GroupMemberStatus = "requested" | "confirmed" | "left" | "rejected";

export interface GroupRecord {
  id: string;
  creatorId: string;
  originLabel: string;
  destLabel: string;
  departureAt: Date;
  targetSize: number;
  status: GroupStatus;
  finalFareToman: number | null;
  notes: string | null;
  createdAt: Date;
}

export interface GroupMemberRecord {
  groupId: string;
  userId: string;
  status: GroupMemberStatus;
  createdAt: Date;
}

export type GroupJoinOutcome = { ok: true } | { ok: false; code: "NOT_FOUND" | "CLOSED" | "ALREADY" | "TOO_MANY" };
export type GroupAcceptOutcome = { ok: true } | { ok: false; code: "NOT_FOUND" | "NOT_REQUESTED" | "GROUP_FULL" | "CLOSED" };

export interface GroupStore {
  /** اتمیک: گروه + عضو سازنده (confirmed)؛ سقف گروه‌های باز سازنده ⇒ false */
  createGroupLimited(g: GroupRecord, maxOpenPerCreator: number, now: Date): Promise<boolean>;
  getGroup(id: string): Promise<GroupRecord | null>;
  /** فقط گروه‌های open آینده‌ی سازندگان فعال، با فیلتر ساده‌ی متنی */
  listOpenGroups(f: { origin?: string; dest?: string }, now: Date, limit: number): Promise<GroupRecord[]>;
  listGroupsForUser(userId: string, limit: number): Promise<GroupRecord[]>;
  listGroupMembers(groupId: string): Promise<GroupMemberRecord[]>;
  getGroupMember(groupId: string, userId: string): Promise<GroupMemberRecord | null>;
  /** اتمیک: عضو جدید requested (یا دوباره‌درخواست پس از left/rejected)؛ سقف عضویت‌های فعال کاربر */
  requestJoinGroup(groupId: string, userId: string, now: Date, maxActiveMemberships: number): Promise<GroupJoinOutcome>;
  /** اتمیک (قفل ردیف گروه): confirmed < targetSize وگرنه GROUP_FULL */
  acceptGroupMember(groupId: string, userId: string, now: Date): Promise<GroupAcceptOutcome>;
  /** رد درخواست (requested→rejected) یا ترک (requested|confirmed→left) */
  setGroupMemberStatus(groupId: string, userId: string, from: GroupMemberStatus[], to: "rejected" | "left"): Promise<boolean>;
  /** انتقال وضعیت گروه فقط از وضعیت‌های `from`؛ وگرنه null */
  transitionGroup(id: string, from: GroupStatus[], patch: { status: GroupStatus; finalFareToman?: number | null }): Promise<GroupRecord | null>;
}

export type ReviewStatus = "visible" | "hidden";
export interface ReviewRecord {
  id: string;
  rideId: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  createdAt: Date;
}

export type ReportTarget = "user" | "ride" | "group" | "review";
export type ReportStatus = "open" | "in_review" | "resolved" | "dismissed";
export interface ReportRecord {
  id: string;
  reporterId: string;
  targetType: ReportTarget;
  targetId: string;
  category: string;
  description: string;
  status: ReportStatus;
  moderatorId: string | null;
  moderatorNotes: string | null;
  createdAt: Date;
  decidedAt: Date | null;
}

export interface ModerationStore {
  /** false ⇒ نظر تکراری برای (سفر، نظردهنده، نظرگیرنده) */
  createReview(r: ReviewRecord): Promise<boolean>;
  getReview(id: string): Promise<ReviewRecord | null>;
  listReviewsAbout(userId: string, includeHidden: boolean, limit: number): Promise<ReviewRecord[]>;
  listReviewsByRide(rideId: string): Promise<ReviewRecord[]>;
  setReviewStatus(id: string, status: ReviewStatus): Promise<ReviewRecord | null>;
  /** فقط نظرهای visible */
  ratingSummary(userId: string): Promise<{ count: number; avg: number | null }>;
  /** false ⇒ گزارش باز تکراری از همین گزارش‌دهنده برای همین هدف */
  createReport(r: ReportRecord): Promise<boolean>;
  getReport(id: string): Promise<ReportRecord | null>;
  listReports(statuses: ReportStatus[] | null, limit: number): Promise<ReportRecord[]>;
  /** فقط از وضعیت‌های `from`؛ وگرنه null */
  updateReport(id: string, from: ReportStatus[], patch: { status: ReportStatus; moderatorId: string; moderatorNotes: string | null; decidedAt: Date | null }): Promise<ReportRecord | null>;
  setUserSuspension(userId: string, status: "active" | "suspended", until: Date | null, reason: string | null): Promise<void>;
  /** تعلیق‌های موقت منقضی‌شده ⇒ active */
  liftExpiredSuspensions(now: Date): Promise<number>;
  listAudit(limit: number): Promise<AuditEntry[]>;
}

/** لینک اشتراک سفر برای نزدیکان. فقط هش توکن ذخیره می‌شود؛ خودِ توکن بعد از ساخت قابل‌بازیابی نیست. */
export interface RideShareRecord {
  id: string;
  rideId: string;
  /** کسی که لینک را ساخته (راننده یا مسافر تأییدشده) */
  userId: string;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface ShareStore {
  /** اتمیک: اگر لینک فعال (لغو/منقضی‌نشده) این کاربر برای این سفر به سقف رسیده باشد false */
  createShareLimited(s: RideShareRecord, maxActive: number, now: Date): Promise<boolean>;
  findShareByTokenHash(tokenHash: string): Promise<RideShareRecord | null>;
  countActiveShares(rideId: string, userId: string, now: Date): Promise<number>;
  /** همه‌ی لینک‌های فعال این کاربر برای این سفر را لغو می‌کند؛ تعداد را برمی‌گرداند */
  revokeShares(rideId: string, userId: string, now: Date): Promise<number>;
  deleteSharesExpiredBefore(date: Date): Promise<number>;
}

/** زمان‌بندی حذف حساب (مهلت پشیمانی ۷ روزه). ردیف فقط تا زمان حذف/لغو وجود دارد و PII ندارد. */
export interface AccountDeletionRecord {
  userId: string;
  requestedAt: Date;
  scheduledAt: Date;
}

export interface AccountStore {
  /** ایجاد یا به‌روزرسانی زمان‌بندی (idempotent) */
  scheduleAccountDeletion(userId: string, requestedAt: Date, scheduledAt: Date): Promise<void>;
  getAccountDeletion(userId: string): Promise<AccountDeletionRecord | null>;
  /** true اگر زمان‌بندی فعالی بود و لغو شد */
  cancelAccountDeletion(userId: string): Promise<boolean>;
  listDueAccountDeletions(now: Date, limit: number): Promise<string[]>;
  /** کلید ذخیره‌ساز تصاویر مدارک کاربر (برای حذف فایل‌ها پیش از ناشناس‌سازی) */
  listUserDocumentKeys(userId: string): Promise<string[]>;
  listMessagesBySender(userId: string, limit: number): Promise<MessageRecord[]>;
  listReviewsByReviewer(userId: string, limit: number): Promise<ReviewRecord[]>;
  listReportsByReporter(userId: string, limit: number): Promise<ReportRecord[]>;
  /**
   * ناشناس‌سازی اتمیک (یک تراکنش): شماره/نام/پروفایل/مدارک/نشست‌ها/اعلان‌ها/پیام‌ها/پیوندهای اشتراک پاک،
   * پلاک خودروها پاک، یادداشت‌های سفر و گروه پاک، درخواست‌های در انتظار منصرف‌شده؛
   * سفرها، درخواست‌ها، نظرها، گزارش‌ها و ممیزی (بدون PII) برای تاریخچه‌ی دیگران می‌مانند.
   * وضعیت حساب «deactivated» و phoneHash با مقدار تصادفی عوض می‌شود تا شماره بتواند دوباره ثبت‌نام کند.
   */
  anonymizeUser(userId: string, anonPhoneHash: string, now: Date): Promise<void>;
}

/** آمار تجمیعی برای پنل ادمین؛ فقط شمارش، هیچ ردیف یا داده‌ی شخصی برنمی‌گردد */
export type StatSeries = "users" | "rides" | "requests" | "reports";
export type StatGroup = "users" | "verification" | "rides" | "requests" | "reports" | "groups" | "reviews";

export interface StatsStore {
  /** تعداد رکوردهای ساخته‌شده در هر روز (روز به وقت تهران، `YYYY-MM-DD`) از `since` به بعد؛ روزهای بدون رکورد نمی‌آیند */
  countCreatedByDay(series: StatSeries, since: Date): Promise<Array<{ day: string; n: number }>>;
  /** تعداد به تفکیک وضعیت (کلیدهای بدون رکورد نمی‌آیند) */
  countByStatus(group: StatGroup): Promise<Record<string, number>>;
}
