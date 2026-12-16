import { and, asc, desc, eq, gt, gte, ilike, inArray, isNull, lt, lte, isNotNull, sql } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import type { Db } from "./client";
import * as t from "./schema";
import {
  PendingExistsError,
  NationalIdTakenError,
  StudentNumberTakenError,
  type AuditEntry,
  type ReviewRecord,
  type ReviewStatus,
  type ReportRecord,
  type ReportStatus,
  type DocumentRecord,
  type AcceptOutcome,
  type CreateRideOutcome,
  type ParticipantRecord,
  type RideRequestRecord,
  type RideSearchFilters,
  type RideSearchRow,
  type NotificationRecord,
  type ChatKind,
  type MessageRecord,
  type GroupRecord,
  type GroupMemberRecord,
  type GroupMemberStatus,
  type GroupStatus,
  type GroupJoinOutcome,
  type GroupAcceptOutcome,
  type OtpChallengeRecord,
  type ProfileRecord,
  type RideRecord,
  type RideShareRecord,
  type AccountDeletionRecord,
  type StatGroup,
  type StatSeries,
  type RideStatus,
  type SessionRecord,
  type Store,
  type SubmissionRecord,
  type UniversityRecord,
  type UserRecord,
  type VehicleRecord,
} from "../auth/ports";

/** کد خطای unique_violation در Postgres */
function isUniqueViolation(e: unknown, constraintPart?: string): boolean {
  const err = e as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } } | null;
  const code = err?.code ?? err?.cause?.code;
  const constraint = err?.constraint ?? err?.cause?.constraint ?? "";
  return code === "23505" && (!constraintPart || constraint.includes(constraintPart));
}

const escapeLike = (s: string): string => s.replace(/[\\%_]/g, (m) => "\\" + m);

/**
 * پیاده‌سازی Drizzle/Postgres پورت‌ها.
 * ⚠️ در محیط ساخت تأییدنشده (درایور pg و Postgres در دسترس نبود). پیش از استفاده «docs/phase-2» را ببینید.
 * عملیات حساس به رقابت با یک دستور SQL اتمیک (WHERE شرطی + RETURNING) انجام می‌شوند.
 */
export class DrizzleStore implements Store {
  constructor(private readonly db: Db) {}

  // ---- کاربران ----
  async findUserByPhoneHash(h: string): Promise<UserRecord | null> {
    const [r] = await this.db.select().from(t.users).where(eq(t.users.phoneHash, h)).limit(1);
    return r ?? null;
  }
  async findUserById(id: string): Promise<UserRecord | null> {
    const [r] = await this.db.select().from(t.users).where(eq(t.users.id, id)).limit(1);
    return r ?? null;
  }
  async createUser(u: Omit<UserRecord, "createdAt">): Promise<UserRecord> {
    const [ins] = await this.db.insert(t.users).values(u).onConflictDoNothing({ target: t.users.phoneHash }).returning();
    if (ins) return ins;
    const existing = await this.findUserByPhoneHash(u.phoneHash);
    if (!existing) throw new Error("ساخت کاربر ناموفق بود");
    return existing;
  }
  async setUserDisplayName(userId: string, name: string): Promise<void> {
    await this.db.update(t.users).set({ displayName: name, updatedAt: new Date() }).where(eq(t.users.id, userId));
  }

  async setUserRole(userId: string, role: UserRecord["role"]): Promise<void> {
    await this.db.update(t.users).set({ role, updatedAt: new Date() }).where(eq(t.users.id, userId));
  }

  // ---- OTP ----
  async invalidateOtpChallenges(phoneHash: string): Promise<void> {
    await this.db.update(t.otpChallenges).set({ consumedAt: new Date(0) }).where(and(eq(t.otpChallenges.phoneHash, phoneHash), isNull(t.otpChallenges.consumedAt)));
  }
  async createOtpChallenge(c: OtpChallengeRecord): Promise<void> {
    await this.db.insert(t.otpChallenges).values(c);
  }
  async getLatestOtpChallenge(phoneHash: string): Promise<OtpChallengeRecord | null> {
    const [r] = await this.db.select().from(t.otpChallenges).where(eq(t.otpChallenges.phoneHash, phoneHash)).orderBy(desc(t.otpChallenges.createdAt)).limit(1);
    return r ?? null;
  }
  async incrementOtpAttempts(id: string): Promise<number> {
    const [r] = await this.db.update(t.otpChallenges).set({ attempts: sql`${t.otpChallenges.attempts} + 1` }).where(eq(t.otpChallenges.id, id)).returning({ attempts: t.otpChallenges.attempts });
    return r?.attempts ?? Number.MAX_SAFE_INTEGER;
  }
  async consumeOtpChallenge(id: string, now: Date): Promise<boolean> {
    const rows = await this.db.update(t.otpChallenges).set({ consumedAt: now }).where(and(eq(t.otpChallenges.id, id), isNull(t.otpChallenges.consumedAt))).returning({ id: t.otpChallenges.id });
    return rows.length === 1;
  }

  // ---- نشست ----
  async createSession(s: SessionRecord): Promise<void> {
    await this.db.insert(t.sessions).values(s);
  }
  async findSessionByTokenHash(h: string): Promise<SessionRecord | null> {
    const [r] = await this.db.select().from(t.sessions).where(eq(t.sessions.tokenHash, h)).limit(1);
    return r ?? null;
  }
  async touchSession(id: string, lastUsedAt: Date, expiresAt: Date): Promise<void> {
    await this.db.update(t.sessions).set({ lastUsedAt, expiresAt }).where(eq(t.sessions.id, id));
  }
  async revokeSession(id: string, now: Date): Promise<void> {
    await this.db.update(t.sessions).set({ revokedAt: now }).where(and(eq(t.sessions.id, id), isNull(t.sessions.revokedAt)));
  }
  async revokeAllSessions(userId: string, now: Date): Promise<void> {
    await this.db.update(t.sessions).set({ revokedAt: now }).where(and(eq(t.sessions.userId, userId), isNull(t.sessions.revokedAt)));
  }

  // ---- دانشگاه ----
  async listUniversities(query: string | undefined, limit: number): Promise<UniversityRecord[]> {
    const q = query?.trim();
    const where = q ? and(eq(t.universities.isActive, true), ilike(t.universities.nameFa, `%${escapeLike(q)}%`)) : eq(t.universities.isActive, true);
    return this.db.select().from(t.universities).where(where).orderBy(asc(t.universities.nameFa)).limit(limit);
  }
  async getUniversity(id: string): Promise<UniversityRecord | null> {
    const [r] = await this.db.select().from(t.universities).where(eq(t.universities.id, id)).limit(1);
    return r ?? null;
  }
  async upsertUniversities(items: Array<{ id: string; nameFa: string; city: string | null }>): Promise<number> {
    if (items.length === 0) return 0;
    const rows = await this.db.insert(t.universities).values(items).onConflictDoNothing({ target: t.universities.nameFa }).returning({ id: t.universities.id });
    return rows.length;
  }

  // ---- پروفایل ----
  async getProfile(userId: string): Promise<ProfileRecord | null> {
    const [r] = await this.db.select().from(t.studentProfiles).where(eq(t.studentProfiles.userId, userId)).limit(1);
    return (r as ProfileRecord | undefined) ?? null;
  }
  async upsertProfile(p: ProfileRecord): Promise<void> {
    try {
      await this.db.insert(t.studentProfiles).values(p).onConflictDoUpdate({
        target: t.studentProfiles.userId,
        set: { universityId: p.universityId, fieldOfStudy: p.fieldOfStudy, studentNumberEnc: p.studentNumberEnc, studentNumberHash: p.studentNumberHash, verificationState: p.verificationState, verifiedAt: p.verifiedAt, gender: p.gender ?? null, nationalIdEnc: p.nationalIdEnc ?? null, nationalIdHash: p.nationalIdHash ?? null },
      });
    } catch (e) {
      if (isUniqueViolation(e, "student_profiles_national_id_uq")) throw new NationalIdTakenError();
      if (isUniqueViolation(e, "student_profiles_uni_number_uq")) throw new StudentNumberTakenError();
      throw e;
    }
  }
  async setProfileVerification(userId: string, state: ProfileRecord["verificationState"], verifiedAt: Date | null): Promise<void> {
    await this.db.update(t.studentProfiles).set({ verificationState: state, verifiedAt }).where(eq(t.studentProfiles.userId, userId));
  }

  // ---- احراز ----
  async createSubmission(sub: SubmissionRecord, docs: DocumentRecord[]): Promise<void> {
    try {
      await this.db.transaction(async (tx) => {
        await tx.insert(t.verificationSubmissions).values(sub);
        if (docs.length > 0) await tx.insert(t.verificationDocuments).values(docs);
      });
    } catch (e) {
      if (isUniqueViolation(e, "verification_one_pending_uq")) throw new PendingExistsError();
      throw e;
    }
  }
  async getSubmission(id: string): Promise<SubmissionRecord | null> {
    const [r] = await this.db.select().from(t.verificationSubmissions).where(eq(t.verificationSubmissions.id, id)).limit(1);
    return r ?? null;
  }
  async getLatestSubmission(userId: string): Promise<SubmissionRecord | null> {
    const [r] = await this.db.select().from(t.verificationSubmissions).where(eq(t.verificationSubmissions.userId, userId)).orderBy(desc(t.verificationSubmissions.submittedAt)).limit(1);
    return r ?? null;
  }
  async listPendingSubmissions(limit: number): Promise<SubmissionRecord[]> {
    return this.db.select().from(t.verificationSubmissions).where(eq(t.verificationSubmissions.status, "pending")).orderBy(asc(t.verificationSubmissions.submittedAt)).limit(limit);
  }
  async getDocumentsForSubmission(submissionId: string): Promise<DocumentRecord[]> {
    return (await this.db.select().from(t.verificationDocuments).where(eq(t.verificationDocuments.submissionId, submissionId))) as DocumentRecord[];
  }
  async getDocument(id: string): Promise<DocumentRecord | null> {
    const [r] = await this.db.select().from(t.verificationDocuments).where(eq(t.verificationDocuments.id, id)).limit(1);
    return (r as DocumentRecord | undefined) ?? null;
  }
  async decideSubmission(id: string, d: { status: Exclude<SubmissionRecord["status"], "pending">; reviewerId: string; reason: string | null; reviewedAt: Date }): Promise<SubmissionRecord | null> {
    const [r] = await this.db.update(t.verificationSubmissions).set({ status: d.status, reviewerId: d.reviewerId, decisionReason: d.reason, reviewedAt: d.reviewedAt }).where(and(eq(t.verificationSubmissions.id, id), eq(t.verificationSubmissions.status, "pending"))).returning();
    return r ?? null;
  }
  async setDocumentsPurgeAfter(submissionId: string, purgeAfter: Date): Promise<void> {
    await this.db.update(t.verificationDocuments).set({ purgeAfter }).where(eq(t.verificationDocuments.submissionId, submissionId));
  }
  async listPurgeableDocuments(now: Date, limit: number): Promise<DocumentRecord[]> {
    return (await this.db.select().from(t.verificationDocuments).where(and(isNotNull(t.verificationDocuments.purgeAfter), lte(t.verificationDocuments.purgeAfter, now))).limit(limit)) as DocumentRecord[];
  }
  async deleteDocuments(ids: string[]): Promise<void> {
    if (ids.length > 0) await this.db.delete(t.verificationDocuments).where(inArray(t.verificationDocuments.id, ids));
  }

  // ---- ممیزی و نگهداری ----
  async appendAudit(e: AuditEntry): Promise<void> {
    await this.db.insert(t.adminAuditLogs).values({ ...e, before: e.before ?? null, after: e.after ?? null, reason: e.reason ?? null, ipHash: e.ipHash ?? null });
  }
  async deleteOtpChallengesBefore(date: Date): Promise<number> {
    const rows = await this.db.delete(t.otpChallenges).where(lt(t.otpChallenges.createdAt, date)).returning({ id: t.otpChallenges.id });
    return rows.length;
  }
  async deleteSessionsExpiredBefore(date: Date): Promise<number> {
    const rows = await this.db.delete(t.sessions).where(lt(t.sessions.expiresAt, date)).returning({ id: t.sessions.id });
    return rows.length;
  }

  // ---- خودرو ----
  async createVehicleLimited(v: VehicleRecord, maxActive: number): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"veh:" + v.ownerId}))`);
      const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.vehicles).where(and(eq(t.vehicles.ownerId, v.ownerId), eq(t.vehicles.status, "active")));
      if ((row?.n ?? 0) >= maxActive) return false;
      await tx.insert(t.vehicles).values(v);
      return true;
    });
  }
  async listVehicles(ownerId: string): Promise<VehicleRecord[]> {
    return (await this.db.select().from(t.vehicles).where(and(eq(t.vehicles.ownerId, ownerId), eq(t.vehicles.status, "active"))).orderBy(asc(t.vehicles.createdAt))) as VehicleRecord[];
  }
  async getVehicle(id: string): Promise<VehicleRecord | null> {
    const [r] = await this.db.select().from(t.vehicles).where(eq(t.vehicles.id, id)).limit(1);
    return (r as VehicleRecord | undefined) ?? null;
  }
  async updateVehicle(id: string, patch: Partial<VehicleRecord>): Promise<void> {
    const { id: _id, ownerId: _o, createdAt: _c, ...safe } = patch;
    if (Object.keys(safe).length > 0) await this.db.update(t.vehicles).set(safe).where(eq(t.vehicles.id, id));
  }
  async countUpcomingRidesForVehicle(vehicleId: string, now: Date): Promise<number> {
    const [row] = await this.db.select({ n: sql<number>`count(*)::int` }).from(t.rides).where(and(eq(t.rides.vehicleId, vehicleId), eq(t.rides.status, "published"), gt(t.rides.departureAt, now)));
    return row?.n ?? 0;
  }

  // ---- سفر ----
  async createRideChecked(r: RideRecord, rules: { minGapMs: number; maxActive: number; now: Date }): Promise<CreateRideOutcome> {
    return this.db.transaction(async (tx) => {
      // قفل به‌ازای راننده؛ دو ثبت هم‌زمان پشت سر هم بررسی می‌شوند
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"ride:" + r.driverId}))`);
      const active = await tx.select({ at: t.rides.departureAt }).from(t.rides).where(and(eq(t.rides.driverId, r.driverId), eq(t.rides.status, "published"), gt(t.rides.departureAt, rules.now)));
      if (active.length >= rules.maxActive) return { ok: false as const, code: "TOO_MANY_ACTIVE" as const };
      if (active.some((a) => Math.abs(a.at.getTime() - r.departureAt.getTime()) < rules.minGapMs)) return { ok: false as const, code: "OVERLAP" as const };
      await tx.insert(t.rides).values(r);
      return { ok: true as const };
    });
  }
  async getRide(id: string): Promise<RideRecord | null> {
    const [r] = await this.db.select().from(t.rides).where(eq(t.rides.id, id)).limit(1);
    return (r as RideRecord | undefined) ?? null;
  }
  async listRidesByDriver(driverId: string, limit: number): Promise<RideRecord[]> {
    return (await this.db.select().from(t.rides).where(eq(t.rides.driverId, driverId)).orderBy(desc(t.rides.departureAt)).limit(limit)) as RideRecord[];
  }
  async transitionRide(id: string, from: RideStatus[], patch: Partial<RideRecord>): Promise<RideRecord | null> {
    const { status, cancelReason, completedAt } = patch;
    const [r] = await this.db
      .update(t.rides)
      .set({ ...(status ? { status } : {}), ...(cancelReason !== undefined ? { cancelReason } : {}), ...(completedAt !== undefined ? { completedAt } : {}) })
      .where(and(eq(t.rides.id, id), inArray(t.rides.status, from)))
      .returning();
    return (r as RideRecord | undefined) ?? null;
  }
  async updateRideDetails(id: string, patch: { fareToman?: number; notes?: string | null; pickupArea?: string | null; pickupDetails?: string | null; seatsTotal?: number }): Promise<RideRecord | null> {
    const set: Record<string, unknown> = {};
    if (patch.pickupDetails !== undefined) set.pickupDetails = patch.pickupDetails;
    if (patch.fareToman !== undefined) set.fareToman = patch.fareToman;
    if (patch.notes !== undefined) set.notes = patch.notes;
    if (patch.pickupArea !== undefined) set.pickupArea = patch.pickupArea;
    if (patch.seatsTotal !== undefined) {
      set.seatsTotal = patch.seatsTotal;
      set.seatsAvailable = patch.seatsTotal;
    }
    if (Object.keys(set).length === 0) return this.getRide(id);
    // تغییر ظرفیت فقط وقتی هیچ صندلی‌ای گرفته نشده (seats_available = seats_total)
    const cond = patch.seatsTotal !== undefined ? and(eq(t.rides.id, id), eq(t.rides.status, "published"), sql`${t.rides.seatsAvailable} = ${t.rides.seatsTotal}`) : and(eq(t.rides.id, id), eq(t.rides.status, "published"));
    const [r] = await this.db.update(t.rides).set(set).where(cond).returning();
    return (r as RideRecord | undefined) ?? null;
  }

  // ---- جستجو و ذخیره ----
  async searchRides(f: RideSearchFilters, now: Date, offset: number, limit: number): Promise<{ rows: RideSearchRow[]; total: number }> {
    // مقایسه‌ی بدون فاصله و نیم‌فاصله (همان نرمال‌سازی نسخه‌ی حافظه)
    const norm = (col: unknown) => sql`lower(replace(replace(${col}, ' ', ''), '‌', ''))`;
    const like = (q: string) => `%${escapeLike(q.replace(/[\s\u200c]/g, "").toLowerCase())}%`;
    const conds = [
      eq(t.rides.status, "published"),
      gt(t.rides.departureAt, now),
      gte(t.rides.seatsAvailable, f.minSeats),
      eq(t.users.status, "active"),
      ...(f.origin ? [sql`${norm(t.rides.originLabel)} LIKE ${like(f.origin)}`] : []),
      ...(f.dest ? [sql`${norm(t.rides.destLabel)} LIKE ${like(f.dest)}`] : []),
      ...(f.from ? [gte(t.rides.departureAt, f.from)] : []),
      ...(f.to ? [lt(t.rides.departureAt, f.to)] : []),
      ...(f.minFare !== undefined ? [gte(t.rides.fareToman, f.minFare)] : []),
      ...(f.maxFare !== undefined ? [lte(t.rides.fareToman, f.maxFare)] : []),
      ...(f.category ? [eq(t.vehicles.category, f.category)] : []),
    ];
    const where = and(...conds);
    const order = f.sort === "cheapest" ? [asc(t.rides.fareToman), asc(t.rides.departureAt), asc(t.rides.id)] : f.sort === "priciest" ? [desc(t.rides.fareToman), asc(t.rides.departureAt), asc(t.rides.id)] : [asc(t.rides.departureAt), asc(t.rides.id)];
    const base = this.db.select({ ride: t.rides, vehicle: t.vehicles, driverName: t.users.displayName }).from(t.rides).innerJoin(t.users, eq(t.users.id, t.rides.driverId)).innerJoin(t.vehicles, eq(t.vehicles.id, t.rides.vehicleId));
    const rows = await base.where(where).orderBy(...order).limit(limit).offset(offset);
    const [c] = await this.db.select({ n: sql<number>`count(*)::int` }).from(t.rides).innerJoin(t.users, eq(t.users.id, t.rides.driverId)).innerJoin(t.vehicles, eq(t.vehicles.id, t.rides.vehicleId)).where(where);
    return { rows: rows as RideSearchRow[], total: c?.n ?? 0 };
  }
  async saveRide(userId: string, rideId: string, at: Date): Promise<void> {
    await this.db.insert(t.savedRides).values({ userId, rideId, createdAt: at }).onConflictDoNothing();
  }
  async unsaveRide(userId: string, rideId: string): Promise<void> {
    await this.db.delete(t.savedRides).where(and(eq(t.savedRides.userId, userId), eq(t.savedRides.rideId, rideId)));
  }
  async isRideSaved(userId: string, rideId: string): Promise<boolean> {
    const [r] = await this.db.select({ x: t.savedRides.rideId }).from(t.savedRides).where(and(eq(t.savedRides.userId, userId), eq(t.savedRides.rideId, rideId))).limit(1);
    return !!r;
  }
  async listSavedRideIds(userId: string, limit: number): Promise<string[]> {
    return (await this.db.select({ id: t.savedRides.rideId }).from(t.savedRides).where(eq(t.savedRides.userId, userId)).orderBy(desc(t.savedRides.createdAt)).limit(limit)).map((r) => r.id);
  }

  // ---- درخواست‌ها ----
  async createRequest(r: RideRequestRecord, rules: { maxPending: number; now: Date }): Promise<{ ok: true } | { ok: false; code: "DUPLICATE" | "TOO_MANY_PENDING" }> {
    try {
      return await this.db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"req:" + r.passengerId}))`);
        const [c] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.rideRequests).where(and(eq(t.rideRequests.passengerId, r.passengerId), eq(t.rideRequests.status, "pending"), gt(t.rideRequests.expiresAt, rules.now)));
        if ((c?.n ?? 0) >= rules.maxPending) return { ok: false as const, code: "TOO_MANY_PENDING" as const };
        await tx.insert(t.rideRequests).values(r);
        return { ok: true as const };
      });
    } catch (e) {
      if (isUniqueViolation(e, "ride_requests_active_uq")) return { ok: false, code: "DUPLICATE" };
      throw e;
    }
  }
  async getRequest(id: string): Promise<RideRequestRecord | null> {
    const [r] = await this.db.select().from(t.rideRequests).where(eq(t.rideRequests.id, id)).limit(1);
    return (r as RideRequestRecord | undefined) ?? null;
  }
  async getActiveRequest(rideId: string, passengerId: string): Promise<RideRequestRecord | null> {
    const [r] = await this.db.select().from(t.rideRequests).where(and(eq(t.rideRequests.rideId, rideId), eq(t.rideRequests.passengerId, passengerId), inArray(t.rideRequests.status, ["pending", "accepted"]))).limit(1);
    return (r as RideRequestRecord | undefined) ?? null;
  }
  async listRequestsForRide(rideId: string): Promise<RideRequestRecord[]> {
    return (await this.db.select().from(t.rideRequests).where(eq(t.rideRequests.rideId, rideId)).orderBy(asc(t.rideRequests.createdAt))) as RideRequestRecord[];
  }
  async listRequestsByPassenger(passengerId: string, limit: number): Promise<RideRequestRecord[]> {
    return (await this.db.select().from(t.rideRequests).where(eq(t.rideRequests.passengerId, passengerId)).orderBy(desc(t.rideRequests.createdAt)).limit(limit)) as RideRequestRecord[];
  }
  /**
   * تأیید اتمیک: ردیف درخواست FOR UPDATE قفل می‌شود، سپس کاهش صندلی با یک UPDATE شرطی
   * (seats_available >= seats) انجام می‌شود؛ هیچ مسیری برای عبور از ظرفیت نیست.
   */
  async listPendingRequestsForDriver(driverId: string, now: Date, limit: number): Promise<RideRequestRecord[]> {
    const rows = await this.db
      .select({ q: t.rideRequests })
      .from(t.rideRequests)
      .innerJoin(t.rides, eq(t.rides.id, t.rideRequests.rideId))
      .where(and(eq(t.rides.driverId, driverId), eq(t.rideRequests.status, "pending"), gt(t.rideRequests.expiresAt, now)))
      .orderBy(desc(t.rideRequests.createdAt))
      .limit(limit);
    return rows.map((r) => r.q as RideRequestRecord);
  }
  async acceptRequest(id: string, now: Date): Promise<AcceptOutcome> {
    return this.db.transaction(async (tx) => {
      const [q] = await tx.select().from(t.rideRequests).where(eq(t.rideRequests.id, id)).for("update").limit(1);
      if (!q) return { ok: false as const, code: "NOT_FOUND" as const };
      if (q.status !== "pending" || q.expiresAt <= now) return { ok: false as const, code: "ALREADY_DECIDED" as const };
      const upd = await tx
        .update(t.rides)
        .set({ seatsAvailable: sql`${t.rides.seatsAvailable} - ${q.seats}` })
        .where(and(eq(t.rides.id, q.rideId), eq(t.rides.status, "published"), gt(t.rides.departureAt, now), gte(t.rides.seatsAvailable, q.seats)))
        .returning({ id: t.rides.id });
      if (upd.length === 0) {
        const [ride] = await tx.select({ status: t.rides.status, at: t.rides.departureAt }).from(t.rides).where(eq(t.rides.id, q.rideId)).limit(1);
        return { ok: false as const, code: !ride || ride.status !== "published" || ride.at <= now ? ("RIDE_CLOSED" as const) : ("RIDE_FULL" as const) };
      }
      const [done] = await tx.update(t.rideRequests).set({ status: "accepted", decidedAt: now }).where(and(eq(t.rideRequests.id, id), eq(t.rideRequests.status, "pending"))).returning();
      await tx.insert(t.rideParticipants).values({ rideId: q.rideId, userId: q.passengerId, seats: q.seats, status: "confirmed", joinedAt: now }).onConflictDoUpdate({ target: [t.rideParticipants.rideId, t.rideParticipants.userId], set: { seats: q.seats, status: "confirmed", joinedAt: now } });
      return { ok: true as const, request: done as RideRequestRecord };
    });
  }
  async decidePending(id: string, to: "rejected" | "withdrawn", now: Date): Promise<RideRequestRecord | null> {
    const [r] = await this.db.update(t.rideRequests).set({ status: to, decidedAt: now }).where(and(eq(t.rideRequests.id, id), eq(t.rideRequests.status, "pending"))).returning();
    return (r as RideRequestRecord | undefined) ?? null;
  }
  async withdrawAccepted(id: string, passengerId: string, lateCancel: boolean, now: Date): Promise<RideRequestRecord | null> {
    return this.db.transaction(async (tx) => {
      const [q] = await tx.update(t.rideRequests).set({ status: "withdrawn", lateCancel, decidedAt: now }).where(and(eq(t.rideRequests.id, id), eq(t.rideRequests.passengerId, passengerId), eq(t.rideRequests.status, "accepted"))).returning();
      if (!q) return null;
      await tx.update(t.rideParticipants).set({ status: "left" }).where(and(eq(t.rideParticipants.rideId, q.rideId), eq(t.rideParticipants.userId, passengerId)));
      await tx.update(t.rides).set({ seatsAvailable: sql`LEAST(${t.rides.seatsTotal}, ${t.rides.seatsAvailable} + ${q.seats})` }).where(eq(t.rides.id, q.rideId));
      return q as RideRequestRecord;
    });
  }
  async removeAccepted(id: string, now: Date): Promise<RideRequestRecord | null> {
    return this.db.transaction(async (tx) => {
      const [q] = await tx.update(t.rideRequests).set({ status: "rejected", decidedAt: now }).where(and(eq(t.rideRequests.id, id), eq(t.rideRequests.status, "accepted"))).returning();
      if (!q) return null;
      await tx.update(t.rideParticipants).set({ status: "removed" }).where(and(eq(t.rideParticipants.rideId, q.rideId), eq(t.rideParticipants.userId, q.passengerId)));
      await tx.update(t.rides).set({ seatsAvailable: sql`LEAST(${t.rides.seatsTotal}, ${t.rides.seatsAvailable} + ${q.seats})` }).where(eq(t.rides.id, q.rideId));
      return q as RideRequestRecord;
    });
  }
  async cancelRequestsForRide(rideId: string, now: Date): Promise<number> {
    return this.db.transaction(async (tx) => {
      const rows = await tx.update(t.rideRequests).set({ status: "cancelled", decidedAt: now }).where(and(eq(t.rideRequests.rideId, rideId), inArray(t.rideRequests.status, ["pending", "accepted"]))).returning({ id: t.rideRequests.id });
      await tx.update(t.rideParticipants).set({ status: "removed" }).where(and(eq(t.rideParticipants.rideId, rideId), eq(t.rideParticipants.status, "confirmed")));
      return rows.length;
    });
  }
  async expirePendingBefore(now: Date): Promise<number> {
    const rows = await this.db.update(t.rideRequests).set({ status: "expired", decidedAt: now }).where(and(eq(t.rideRequests.status, "pending"), lte(t.rideRequests.expiresAt, now))).returning({ id: t.rideRequests.id });
    return rows.length;
  }
  async getParticipant(rideId: string, userId: string): Promise<ParticipantRecord | null> {
    const [r] = await this.db.select().from(t.rideParticipants).where(and(eq(t.rideParticipants.rideId, rideId), eq(t.rideParticipants.userId, userId))).limit(1);
    return (r as ParticipantRecord | undefined) ?? null;
  }
  async listParticipants(rideId: string): Promise<ParticipantRecord[]> {
    return (await this.db.select().from(t.rideParticipants).where(and(eq(t.rideParticipants.rideId, rideId), eq(t.rideParticipants.status, "confirmed")))) as ParticipantRecord[];
  }

  // ---- اعلان‌ها ----
  async createNotification(n: NotificationRecord): Promise<void> {
    await this.db.insert(t.notifications).values(n);
  }
  async listNotifications(userId: string, limit: number): Promise<NotificationRecord[]> {
    return (await this.db.select().from(t.notifications).where(eq(t.notifications.userId, userId)).orderBy(desc(t.notifications.createdAt), desc(t.notifications.id)).limit(limit)) as NotificationRecord[];
  }
  async countUnreadNotifications(userId: string): Promise<number> {
    const [r] = await this.db.select({ n: sql<number>`count(*)::int` }).from(t.notifications).where(and(eq(t.notifications.userId, userId), isNull(t.notifications.readAt)));
    return r?.n ?? 0;
  }
  async markNotificationsRead(userId: string, ids: string[] | null, now: Date): Promise<number> {
    if (ids !== null && ids.length === 0) return 0;
    const where = and(eq(t.notifications.userId, userId), isNull(t.notifications.readAt), ...(ids ? [inArray(t.notifications.id, ids)] : []));
    const rows = await this.db.update(t.notifications).set({ readAt: now }).where(where).returning({ id: t.notifications.id });
    return rows.length;
  }
  async deleteReadNotificationsBefore(date: Date): Promise<number> {
    const rows = await this.db.delete(t.notifications).where(and(isNotNull(t.notifications.readAt), lt(t.notifications.createdAt, date))).returning({ id: t.notifications.id });
    return rows.length;
  }

  // ---- چت ----
  async createMessage(m: Omit<MessageRecord, "seq">): Promise<MessageRecord> {
    const [r] = await this.db.insert(t.messages).values(m).returning();
    return r as MessageRecord;
  }
  async listMessages(kind: ChatKind, targetId: string, o: { afterSeq?: number; beforeSeq?: number; limit: number }): Promise<MessageRecord[]> {
    const base = and(eq(t.messages.kind, kind), eq(t.messages.targetId, targetId));
    if (o.afterSeq !== undefined) return (await this.db.select().from(t.messages).where(and(base, gt(t.messages.seq, o.afterSeq))).orderBy(asc(t.messages.seq)).limit(o.limit)) as MessageRecord[];
    const where = o.beforeSeq !== undefined ? and(base, lt(t.messages.seq, o.beforeSeq)) : base;
    const rows = (await this.db.select().from(t.messages).where(where).orderBy(desc(t.messages.seq)).limit(o.limit)) as MessageRecord[];
    return rows.reverse();
  }
  async latestMessage(kind: ChatKind, targetId: string): Promise<MessageRecord | null> {
    const [r] = await this.db.select().from(t.messages).where(and(eq(t.messages.kind, kind), eq(t.messages.targetId, targetId))).orderBy(desc(t.messages.seq)).limit(1);
    return (r as MessageRecord | undefined) ?? null;
  }
  async getReadSeq(userId: string, kind: ChatKind, targetId: string): Promise<number> {
    const [r] = await this.db.select({ s: t.chatReads.lastReadSeq }).from(t.chatReads).where(and(eq(t.chatReads.userId, userId), eq(t.chatReads.kind, kind), eq(t.chatReads.targetId, targetId))).limit(1);
    return r?.s ?? 0;
  }
  async setReadSeq(userId: string, kind: ChatKind, targetId: string, seq: number): Promise<void> {
    await this.db
      .insert(t.chatReads)
      .values({ userId, kind, targetId, lastReadSeq: seq })
      .onConflictDoUpdate({ target: [t.chatReads.userId, t.chatReads.kind, t.chatReads.targetId], set: { lastReadSeq: sql`GREATEST(${t.chatReads.lastReadSeq}, ${seq})` } });
  }
  async countUnreadMessages(userId: string, kind: ChatKind, targetId: string): Promise<number> {
    const read = await this.getReadSeq(userId, kind, targetId);
    const [r] = await this.db.select({ n: sql<number>`count(*)::int` }).from(t.messages).where(and(eq(t.messages.kind, kind), eq(t.messages.targetId, targetId), gt(t.messages.seq, read), sql`${t.messages.senderId} <> ${userId}`));
    return r?.n ?? 0;
  }
  async deleteMessagesBefore(date: Date): Promise<number> {
    const rows = await this.db.delete(t.messages).where(lt(t.messages.createdAt, date)).returning({ id: t.messages.id });
    return rows.length;
  }

  // ---- گروه تاکسی ----
  async createGroupLimited(g: GroupRecord, maxOpenPerCreator: number, now: Date): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      // قفل ردیف کاربر سازنده برای سریال‌شدن ساخت‌های هم‌زمان
      await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, g.creatorId)).for("update");
      const [c] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.sharedRideGroups).where(and(eq(t.sharedRideGroups.creatorId, g.creatorId), eq(t.sharedRideGroups.status, "open"), gt(t.sharedRideGroups.departureAt, now)));
      if ((c?.n ?? 0) >= maxOpenPerCreator) return false;
      await tx.insert(t.sharedRideGroups).values(g);
      await tx.insert(t.sharedRideGroupMembers).values({ groupId: g.id, userId: g.creatorId, status: "confirmed", createdAt: g.createdAt });
      return true;
    });
  }
  async getGroup(id: string): Promise<GroupRecord | null> {
    const [r] = await this.db.select().from(t.sharedRideGroups).where(eq(t.sharedRideGroups.id, id)).limit(1);
    return (r as GroupRecord | undefined) ?? null;
  }
  async listOpenGroups(f: { origin?: string; dest?: string }, now: Date, limit: number): Promise<GroupRecord[]> {
    const norm = (col: unknown) => sql`lower(replace(replace(${col}, ' ', ''), '‌', ''))`;
    const like = (v: string) => `%${escapeLike(v.replace(/[\s\u200c]/g, "").toLowerCase())}%`;
    const rows = await this.db
      .select({ g: t.sharedRideGroups })
      .from(t.sharedRideGroups)
      .innerJoin(t.users, eq(t.users.id, t.sharedRideGroups.creatorId))
      .where(and(eq(t.sharedRideGroups.status, "open"), gt(t.sharedRideGroups.departureAt, now), eq(t.users.status, "active"), ...(f.origin ? [sql`${norm(t.sharedRideGroups.originLabel)} LIKE ${like(f.origin)}`] : []), ...(f.dest ? [sql`${norm(t.sharedRideGroups.destLabel)} LIKE ${like(f.dest)}`] : [])))
      .orderBy(asc(t.sharedRideGroups.departureAt))
      .limit(limit);
    return rows.map((r) => r.g as GroupRecord);
  }
  async listGroupsForUser(userId: string, limit: number): Promise<GroupRecord[]> {
    const rows = await this.db
      .select({ g: t.sharedRideGroups })
      .from(t.sharedRideGroupMembers)
      .innerJoin(t.sharedRideGroups, eq(t.sharedRideGroups.id, t.sharedRideGroupMembers.groupId))
      .where(and(eq(t.sharedRideGroupMembers.userId, userId), inArray(t.sharedRideGroupMembers.status, ["requested", "confirmed"])))
      .orderBy(desc(t.sharedRideGroups.departureAt))
      .limit(limit);
    return rows.map((r) => r.g as GroupRecord);
  }
  async listGroupMembers(groupId: string): Promise<GroupMemberRecord[]> {
    return (await this.db.select().from(t.sharedRideGroupMembers).where(eq(t.sharedRideGroupMembers.groupId, groupId))) as GroupMemberRecord[];
  }
  async getGroupMember(groupId: string, userId: string): Promise<GroupMemberRecord | null> {
    const [r] = await this.db.select().from(t.sharedRideGroupMembers).where(and(eq(t.sharedRideGroupMembers.groupId, groupId), eq(t.sharedRideGroupMembers.userId, userId))).limit(1);
    return (r as GroupMemberRecord | undefined) ?? null;
  }
  async requestJoinGroup(groupId: string, userId: string, now: Date, maxActiveMemberships: number): Promise<GroupJoinOutcome> {
    return this.db.transaction(async (tx) => {
      await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, userId)).for("update");
      const [g] = await tx.select().from(t.sharedRideGroups).where(eq(t.sharedRideGroups.id, groupId)).limit(1);
      if (!g) return { ok: false as const, code: "NOT_FOUND" as const };
      if (g.status !== "open" || g.departureAt <= now) return { ok: false as const, code: "CLOSED" as const };
      const [cur] = await tx.select().from(t.sharedRideGroupMembers).where(and(eq(t.sharedRideGroupMembers.groupId, groupId), eq(t.sharedRideGroupMembers.userId, userId))).limit(1);
      if (cur && (cur.status === "requested" || cur.status === "confirmed")) return { ok: false as const, code: "ALREADY" as const };
      const [c] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(t.sharedRideGroupMembers)
        .innerJoin(t.sharedRideGroups, eq(t.sharedRideGroups.id, t.sharedRideGroupMembers.groupId))
        .where(and(eq(t.sharedRideGroupMembers.userId, userId), inArray(t.sharedRideGroupMembers.status, ["requested", "confirmed"]), inArray(t.sharedRideGroups.status, ["open", "ready", "ordered"])));
      if ((c?.n ?? 0) >= maxActiveMemberships) return { ok: false as const, code: "TOO_MANY" as const };
      await tx.insert(t.sharedRideGroupMembers).values({ groupId, userId, status: "requested", createdAt: now }).onConflictDoUpdate({ target: [t.sharedRideGroupMembers.groupId, t.sharedRideGroupMembers.userId], set: { status: "requested", createdAt: now } });
      return { ok: true as const };
    });
  }
  async acceptGroupMember(groupId: string, userId: string, now: Date): Promise<GroupAcceptOutcome> {
    return this.db.transaction(async (tx) => {
      const [g] = await tx.select().from(t.sharedRideGroups).where(eq(t.sharedRideGroups.id, groupId)).for("update").limit(1);
      if (!g) return { ok: false as const, code: "NOT_FOUND" as const };
      if (g.status !== "open" || g.departureAt <= now) return { ok: false as const, code: "CLOSED" as const };
      const [m] = await tx.select().from(t.sharedRideGroupMembers).where(and(eq(t.sharedRideGroupMembers.groupId, groupId), eq(t.sharedRideGroupMembers.userId, userId))).limit(1);
      if (!m || m.status !== "requested") return { ok: false as const, code: "NOT_REQUESTED" as const };
      const [c] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.sharedRideGroupMembers).where(and(eq(t.sharedRideGroupMembers.groupId, groupId), eq(t.sharedRideGroupMembers.status, "confirmed")));
      if ((c?.n ?? 0) >= g.targetSize) return { ok: false as const, code: "GROUP_FULL" as const };
      await tx.update(t.sharedRideGroupMembers).set({ status: "confirmed" }).where(and(eq(t.sharedRideGroupMembers.groupId, groupId), eq(t.sharedRideGroupMembers.userId, userId)));
      return { ok: true as const };
    });
  }
  async setGroupMemberStatus(groupId: string, userId: string, from: GroupMemberStatus[], to: "rejected" | "left"): Promise<boolean> {
    const rows = await this.db.update(t.sharedRideGroupMembers).set({ status: to }).where(and(eq(t.sharedRideGroupMembers.groupId, groupId), eq(t.sharedRideGroupMembers.userId, userId), inArray(t.sharedRideGroupMembers.status, from))).returning({ u: t.sharedRideGroupMembers.userId });
    return rows.length > 0;
  }
  async transitionGroup(id: string, from: GroupStatus[], patch: { status: GroupStatus; finalFareToman?: number | null }): Promise<GroupRecord | null> {
    const [r] = await this.db
      .update(t.sharedRideGroups)
      .set({ status: patch.status, ...(patch.finalFareToman !== undefined ? { finalFareToman: patch.finalFareToman } : {}) })
      .where(and(eq(t.sharedRideGroups.id, id), inArray(t.sharedRideGroups.status, from)))
      .returning();
    return (r as GroupRecord | undefined) ?? null;
  }

  // ---- moderation
  async createReview(r: ReviewRecord): Promise<boolean> {
    const rows = await this.db.insert(t.reviews).values(r).onConflictDoNothing().returning({ id: t.reviews.id });
    return rows.length > 0;
  }
  async getReview(id: string): Promise<ReviewRecord | null> {
    const [r] = await this.db.select().from(t.reviews).where(eq(t.reviews.id, id)).limit(1);
    return (r as ReviewRecord | undefined) ?? null;
  }
  async listReviewsAbout(userId: string, includeHidden: boolean, limit: number): Promise<ReviewRecord[]> {
    const cond = includeHidden ? eq(t.reviews.revieweeId, userId) : and(eq(t.reviews.revieweeId, userId), eq(t.reviews.status, "visible"));
    return (await this.db.select().from(t.reviews).where(cond).orderBy(desc(t.reviews.createdAt), desc(t.reviews.id)).limit(limit)) as ReviewRecord[];
  }
  async listReviewsByRide(rideId: string): Promise<ReviewRecord[]> {
    return (await this.db.select().from(t.reviews).where(eq(t.reviews.rideId, rideId))) as ReviewRecord[];
  }
  async setReviewStatus(id: string, status: ReviewStatus): Promise<ReviewRecord | null> {
    const [r] = await this.db.update(t.reviews).set({ status }).where(eq(t.reviews.id, id)).returning();
    return (r as ReviewRecord | undefined) ?? null;
  }
  async ratingSummary(userId: string): Promise<{ count: number; avg: number | null }> {
    const [r] = await this.db
      .select({ count: sql<number>`count(*)::int`, avg: sql<number | null>`avg(${t.reviews.rating})::float8` })
      .from(t.reviews)
      .where(and(eq(t.reviews.revieweeId, userId), eq(t.reviews.status, "visible")));
    return { count: r?.count ?? 0, avg: r?.avg ?? null };
  }
  async createReport(r: ReportRecord): Promise<boolean> {
    const rows = await this.db.insert(t.reports).values(r).onConflictDoNothing().returning({ id: t.reports.id });
    return rows.length > 0;
  }
  async getReport(id: string): Promise<ReportRecord | null> {
    const [r] = await this.db.select().from(t.reports).where(eq(t.reports.id, id)).limit(1);
    return (r as ReportRecord | undefined) ?? null;
  }
  async listReports(statuses: ReportStatus[] | null, limit: number): Promise<ReportRecord[]> {
    const q = this.db.select().from(t.reports);
    const rows = statuses ? await q.where(inArray(t.reports.status, statuses)).orderBy(desc(t.reports.createdAt), desc(t.reports.id)).limit(limit) : await q.orderBy(desc(t.reports.createdAt), desc(t.reports.id)).limit(limit);
    return rows as ReportRecord[];
  }
  async updateReport(id: string, from: ReportStatus[], patch: { status: ReportStatus; moderatorId: string; moderatorNotes: string | null; decidedAt: Date | null }): Promise<ReportRecord | null> {
    const [r] = await this.db.update(t.reports).set(patch).where(and(eq(t.reports.id, id), inArray(t.reports.status, from))).returning();
    return (r as ReportRecord | undefined) ?? null;
  }
  async setUserSuspension(userId: string, status: "active" | "suspended", until: Date | null, reason: string | null): Promise<void> {
    await this.db
      .update(t.users)
      .set({ status, suspendedUntil: status === "suspended" ? until : null, suspendReason: status === "suspended" ? reason : null, updatedAt: new Date() })
      .where(eq(t.users.id, userId));
  }
  async liftExpiredSuspensions(now: Date): Promise<number> {
    const rows = await this.db
      .update(t.users)
      .set({ status: "active", suspendedUntil: null, suspendReason: null, updatedAt: now })
      .where(and(eq(t.users.status, "suspended"), isNotNull(t.users.suspendedUntil), lte(t.users.suspendedUntil, now)))
      .returning({ id: t.users.id });
    return rows.length;
  }
  async listAudit(limit: number): Promise<AuditEntry[]> {
    const rows = await this.db.select().from(t.adminAuditLogs).orderBy(desc(t.adminAuditLogs.createdAt), desc(t.adminAuditLogs.id)).limit(limit);
    return rows.map((r) => ({ ...r, before: r.before ?? undefined, after: r.after ?? undefined })) as AuditEntry[];
  }

  // ---- لینک اشتراک سفر
  async createShareLimited(sh: RideShareRecord, maxActive: number, now: Date): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"share:" + sh.rideId + ":" + sh.userId}))`);
      const [row] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(t.rideShares)
        .where(and(eq(t.rideShares.rideId, sh.rideId), eq(t.rideShares.userId, sh.userId), isNull(t.rideShares.revokedAt), gt(t.rideShares.expiresAt, now)));
      if ((row?.n ?? 0) >= maxActive) return false;
      await tx.insert(t.rideShares).values(sh);
      return true;
    });
  }
  async findShareByTokenHash(tokenHash: string): Promise<RideShareRecord | null> {
    const [r] = await this.db.select().from(t.rideShares).where(eq(t.rideShares.tokenHash, tokenHash)).limit(1);
    return (r as RideShareRecord | undefined) ?? null;
  }
  async countActiveShares(rideId: string, userId: string, now: Date): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(t.rideShares)
      .where(and(eq(t.rideShares.rideId, rideId), eq(t.rideShares.userId, userId), isNull(t.rideShares.revokedAt), gt(t.rideShares.expiresAt, now)));
    return row?.n ?? 0;
  }
  async revokeShares(rideId: string, userId: string, now: Date): Promise<number> {
    const rows = await this.db
      .update(t.rideShares)
      .set({ revokedAt: now })
      .where(and(eq(t.rideShares.rideId, rideId), eq(t.rideShares.userId, userId), isNull(t.rideShares.revokedAt), gt(t.rideShares.expiresAt, now)))
      .returning({ id: t.rideShares.id });
    return rows.length;
  }
  async deleteSharesExpiredBefore(date: Date): Promise<number> {
    const rows = await this.db.delete(t.rideShares).where(lt(t.rideShares.expiresAt, date)).returning({ id: t.rideShares.id });
    return rows.length;
  }

  // ---- حذف حساب
  async scheduleAccountDeletion(userId: string, requestedAt: Date, scheduledAt: Date): Promise<void> {
    await this.db.insert(t.accountDeletions).values({ userId, requestedAt, scheduledAt }).onConflictDoUpdate({ target: t.accountDeletions.userId, set: { requestedAt, scheduledAt } });
  }
  async getAccountDeletion(userId: string): Promise<AccountDeletionRecord | null> {
    const [r] = await this.db.select().from(t.accountDeletions).where(eq(t.accountDeletions.userId, userId)).limit(1);
    return (r as AccountDeletionRecord | undefined) ?? null;
  }
  async cancelAccountDeletion(userId: string): Promise<boolean> {
    const rows = await this.db.delete(t.accountDeletions).where(eq(t.accountDeletions.userId, userId)).returning({ u: t.accountDeletions.userId });
    return rows.length > 0;
  }
  async listDueAccountDeletions(now: Date, limit: number): Promise<string[]> {
    const rows = await this.db.select({ u: t.accountDeletions.userId }).from(t.accountDeletions).where(lte(t.accountDeletions.scheduledAt, now)).orderBy(asc(t.accountDeletions.scheduledAt)).limit(limit);
    return rows.map((r) => r.u);
  }
  async listUserDocumentKeys(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ k: t.verificationDocuments.storageKey })
      .from(t.verificationDocuments)
      .innerJoin(t.verificationSubmissions, eq(t.verificationSubmissions.id, t.verificationDocuments.submissionId))
      .where(eq(t.verificationSubmissions.userId, userId));
    return rows.map((r) => r.k);
  }
  async listMessagesBySender(userId: string, limit: number): Promise<MessageRecord[]> {
    return (await this.db.select().from(t.messages).where(eq(t.messages.senderId, userId)).orderBy(asc(t.messages.seq)).limit(limit)) as MessageRecord[];
  }
  async listReviewsByReviewer(userId: string, limit: number): Promise<ReviewRecord[]> {
    return (await this.db.select().from(t.reviews).where(eq(t.reviews.reviewerId, userId)).orderBy(asc(t.reviews.createdAt)).limit(limit)) as ReviewRecord[];
  }
  async listReportsByReporter(userId: string, limit: number): Promise<ReportRecord[]> {
    return (await this.db.select().from(t.reports).where(eq(t.reports.reporterId, userId)).orderBy(asc(t.reports.createdAt)).limit(limit)) as ReportRecord[];
  }
  async anonymizeUser(userId: string, anonPhoneHash: string, now: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [u] = await tx.select({ ph: t.users.phoneHash }).from(t.users).where(eq(t.users.id, userId)).limit(1);
      if (!u) return;
      await tx
        .update(t.users)
        .set({ phoneHash: anonPhoneHash, phoneEnc: "", displayName: "کاربر حذف‌شده", status: "deactivated", suspendedUntil: null, suspendReason: null, role: "student", updatedAt: now })
        .where(eq(t.users.id, userId));
      await tx.delete(t.otpChallenges).where(eq(t.otpChallenges.phoneHash, u.ph));
      await tx.delete(t.sessions).where(eq(t.sessions.userId, userId));
      await tx.delete(t.studentProfiles).where(eq(t.studentProfiles.userId, userId));
      const subIds = tx.select({ id: t.verificationSubmissions.id }).from(t.verificationSubmissions).where(eq(t.verificationSubmissions.userId, userId));
      await tx.delete(t.verificationDocuments).where(inArray(t.verificationDocuments.submissionId, subIds));
      await tx.delete(t.verificationSubmissions).where(eq(t.verificationSubmissions.userId, userId));
      await tx.update(t.vehicles).set({ plateEnc: "", plateLast2: "--", status: "disabled" }).where(eq(t.vehicles.ownerId, userId));
      await tx.update(t.rides).set({ notes: null, pickupDetails: null }).where(eq(t.rides.driverId, userId));
      await tx.update(t.rideRequests).set({ status: "withdrawn", decidedAt: now }).where(and(eq(t.rideRequests.passengerId, userId), eq(t.rideRequests.status, "pending")));
      await tx.update(t.rideRequests).set({ message: null }).where(eq(t.rideRequests.passengerId, userId));
      await tx.update(t.sharedRideGroups).set({ notes: null }).where(eq(t.sharedRideGroups.creatorId, userId));
      await tx.update(t.sharedRideGroupMembers).set({ status: "left" }).where(and(eq(t.sharedRideGroupMembers.userId, userId), eq(t.sharedRideGroupMembers.status, "requested")));
      await tx.delete(t.savedRides).where(eq(t.savedRides.userId, userId));
      await tx.delete(t.notifications).where(eq(t.notifications.userId, userId));
      await tx.delete(t.chatReads).where(eq(t.chatReads.userId, userId));
      await tx.delete(t.messages).where(eq(t.messages.senderId, userId));
      await tx.delete(t.rideShares).where(eq(t.rideShares.userId, userId));
      await tx.delete(t.accountDeletions).where(eq(t.accountDeletions.userId, userId));
    });
  }

  // ---- آمار ادمین
  async countCreatedByDay(series: StatSeries, since: Date): Promise<Array<{ day: string; n: number }>> {
    const col = series === "users" ? t.users.createdAt : series === "rides" ? t.rides.createdAt : series === "requests" ? t.rideRequests.createdAt : t.reports.createdAt;
    const table = series === "users" ? t.users : series === "rides" ? t.rides : series === "requests" ? t.rideRequests : t.reports;
    const day = sql<string>`to_char(${col} AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD')`;
    const rows = await this.db.select({ day, n: sql<number>`count(*)::int` }).from(table).where(gte(col, since)).groupBy(day);
    return rows.map((r) => ({ day: r.day, n: Number(r.n) }));
  }
  private async grouped(from: PgTable, col: AnyPgColumn): Promise<Record<string, number>> {
    const rows = await this.db.select({ k: sql<string>`${col}::text`, n: sql<number>`count(*)::int` }).from(from).groupBy(col);
    const out: Record<string, number> = {};
    for (const r of rows) out[r.k] = Number(r.n);
    return out;
  }
  async countByStatus(group: StatGroup): Promise<Record<string, number>> {
    switch (group) {
      case "users": return this.grouped(t.users, t.users.status);
      case "verification": return this.grouped(t.studentProfiles, t.studentProfiles.verificationState);
      case "rides": return this.grouped(t.rides, t.rides.status);
      case "requests": return this.grouped(t.rideRequests, t.rideRequests.status);
      case "reports": return this.grouped(t.reports, t.reports.status);
      case "groups": return this.grouped(t.sharedRideGroups, t.sharedRideGroups.status);
      case "reviews": return this.grouped(t.reviews, t.reviews.status);
    }
  }
}
