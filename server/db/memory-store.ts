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
  type RequestStatus,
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

/** پیاده‌سازی درون‌حافظه‌ای برای تست‌ها (و اجرای بدون دیتابیس). تک‌نخی، پس عملیات اتمیک‌اند. */
export class MemoryStore implements Store {
  users = new Map<string, UserRecord>();
  challenges: OtpChallengeRecord[] = [];
  sessions = new Map<string, SessionRecord>();
  universities = new Map<string, UniversityRecord>();
  profiles = new Map<string, ProfileRecord>();
  submissions = new Map<string, SubmissionRecord>();
  documents = new Map<string, DocumentRecord>();
  audit: AuditEntry[] = [];
  reviews: ReviewRecord[] = [];
  reports: ReportRecord[] = [];
  vehicles = new Map<string, VehicleRecord>();
  rides = new Map<string, RideRecord>();
  requests = new Map<string, RideRequestRecord>();
  participants = new Map<string, ParticipantRecord>();
  notifications: NotificationRecord[] = [];
  messages: MessageRecord[] = [];
  private seqCounter = 0;
  reads = new Map<string, number>();
  groups = new Map<string, GroupRecord>();
  groupMembers = new Map<string, GroupMemberRecord>();
  saved = new Map<string, Date>(); // `${userId}:${rideId}`
  shares = new Map<string, RideShareRecord>();
  deletions = new Map<string, AccountDeletionRecord>();

  async findUserByPhoneHash(h: string) {
    return [...this.users.values()].find((u) => u.phoneHash === h) ?? null;
  }
  async findUserById(id: string) {
    return this.users.get(id) ?? null;
  }
  async createUser(u: Omit<UserRecord, "createdAt">) {
    const existing = await this.findUserByPhoneHash(u.phoneHash);
    if (existing) return existing;
    const rec: UserRecord = { ...u, createdAt: new Date() };
    this.users.set(rec.id, rec);
    return rec;
  }
  async setUserDisplayName(userId: string, name: string) {
    const u = this.users.get(userId);
    if (u) u.displayName = name;
  }

  async setUserRole(userId: string, role: UserRecord["role"]) {
    const u = this.users.get(userId);
    if (u) u.role = role;
  }

  async invalidateOtpChallenges(phoneHash: string) {
    for (const c of this.challenges) if (c.phoneHash === phoneHash && !c.consumedAt) c.consumedAt = new Date(0);
  }
  async createOtpChallenge(c: OtpChallengeRecord) {
    this.challenges.push({ ...c });
  }
  async getLatestOtpChallenge(phoneHash: string) {
    const list = this.challenges.filter((c) => c.phoneHash === phoneHash);
    return list.length ? ({ ...list[list.length - 1] } as OtpChallengeRecord) : null;
  }
  async incrementOtpAttempts(id: string) {
    const c = this.challenges.find((x) => x.id === id);
    if (!c) return Number.MAX_SAFE_INTEGER;
    c.attempts += 1;
    return c.attempts;
  }
  async consumeOtpChallenge(id: string, now: Date) {
    const c = this.challenges.find((x) => x.id === id);
    if (!c || c.consumedAt) return false;
    c.consumedAt = now;
    return true;
  }

  async createSession(s: SessionRecord) {
    this.sessions.set(s.id, { ...s });
  }
  async findSessionByTokenHash(h: string) {
    const s = [...this.sessions.values()].find((x) => x.tokenHash === h);
    return s ? { ...s } : null;
  }
  async touchSession(id: string, lastUsedAt: Date, expiresAt: Date) {
    const s = this.sessions.get(id);
    if (s) Object.assign(s, { lastUsedAt, expiresAt });
  }
  async revokeSession(id: string, now: Date) {
    const s = this.sessions.get(id);
    if (s && !s.revokedAt) s.revokedAt = now;
  }
  async revokeAllSessions(userId: string, now: Date) {
    for (const s of this.sessions.values()) if (s.userId === userId && !s.revokedAt) s.revokedAt = now;
  }

  async listUniversities(query: string | undefined, limit: number) {
    const q = query?.trim();
    return [...this.universities.values()]
      .filter((u) => u.isActive && (!q || u.nameFa.includes(q) || (u.city ?? "").includes(q)))
      .sort((a, b) => a.nameFa.localeCompare(b.nameFa, "fa"))
      .slice(0, limit);
  }
  async getUniversity(id: string) {
    return this.universities.get(id) ?? null;
  }
  async upsertUniversities(items: Array<{ id: string; nameFa: string; city: string | null }>) {
    let n = 0;
    for (const i of items) {
      if ([...this.universities.values()].some((u) => u.nameFa === i.nameFa)) continue;
      this.universities.set(i.id, { ...i, isActive: true });
      n++;
    }
    return n;
  }

  async getProfile(userId: string) {
    const p = this.profiles.get(userId);
    return p ? { ...p } : null;
  }
  async upsertProfile(p: ProfileRecord) {
    for (const other of this.profiles.values()) {
      if (other.userId !== p.userId && other.universityId === p.universityId && other.studentNumberHash === p.studentNumberHash) {
        throw new StudentNumberTakenError();
      }
      if (p.nationalIdHash && other.userId !== p.userId && other.nationalIdHash === p.nationalIdHash) throw new NationalIdTakenError();
    }
    this.profiles.set(p.userId, { ...p });
  }
  async setProfileVerification(userId: string, state: ProfileRecord["verificationState"], verifiedAt: Date | null) {
    const p = this.profiles.get(userId);
    if (p) Object.assign(p, { verificationState: state, verifiedAt });
  }

  async createSubmission(sub: SubmissionRecord, docs: DocumentRecord[]) {
    if ([...this.submissions.values()].some((s) => s.userId === sub.userId && s.status === "pending")) throw new PendingExistsError();
    this.submissions.set(sub.id, { ...sub });
    for (const d of docs) this.documents.set(d.id, { ...d });
  }
  async getSubmission(id: string) {
    const s = this.submissions.get(id);
    return s ? { ...s } : null;
  }
  async getLatestSubmission(userId: string) {
    const list = [...this.submissions.values()].filter((s) => s.userId === userId).sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
    const s = list[list.length - 1];
    return s ? { ...s } : null;
  }
  async listPendingSubmissions(limit: number) {
    return [...this.submissions.values()].filter((s) => s.status === "pending").slice(0, limit).map((s) => ({ ...s }));
  }
  async getDocumentsForSubmission(id: string) {
    return [...this.documents.values()].filter((d) => d.submissionId === id).map((d) => ({ ...d }));
  }
  async getDocument(id: string) {
    const d = this.documents.get(id);
    return d ? { ...d } : null;
  }
  async decideSubmission(id: string, d: { status: Exclude<SubmissionRecord["status"], "pending">; reviewerId: string; reason: string | null; reviewedAt: Date }) {
    const s = this.submissions.get(id);
    if (!s || s.status !== "pending") return null;
    Object.assign(s, { status: d.status, reviewerId: d.reviewerId, decisionReason: d.reason, reviewedAt: d.reviewedAt });
    return { ...s };
  }
  async setDocumentsPurgeAfter(submissionId: string, purgeAfter: Date) {
    for (const d of this.documents.values()) if (d.submissionId === submissionId) d.purgeAfter = purgeAfter;
  }
  async listPurgeableDocuments(now: Date, limit: number) {
    return [...this.documents.values()].filter((d) => d.purgeAfter && d.purgeAfter <= now).slice(0, limit).map((d) => ({ ...d }));
  }
  async deleteDocuments(ids: string[]) {
    for (const id of ids) this.documents.delete(id);
  }

  async appendAudit(e: AuditEntry) {
    this.audit.push({ ...e });
  }

  async deleteOtpChallengesBefore(date: Date) {
    const before = this.challenges.length;
    this.challenges = this.challenges.filter((c) => c.createdAt >= date);
    return before - this.challenges.length;
  }
  async deleteSessionsExpiredBefore(date: Date) {
    let n = 0;
    for (const [id, s] of this.sessions) if (s.expiresAt < date) (this.sessions.delete(id), n++);
    return n;
  }

  // ---- خودرو ----
  async createVehicleLimited(v: VehicleRecord, maxActive: number) {
    const active = [...this.vehicles.values()].filter((x) => x.ownerId === v.ownerId && x.status === "active").length;
    if (active >= maxActive) return false;
    this.vehicles.set(v.id, { ...v });
    return true;
  }
  async listVehicles(ownerId: string) {
    return [...this.vehicles.values()].filter((v) => v.ownerId === ownerId && v.status === "active").sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((v) => ({ ...v }));
  }
  async getVehicle(id: string) {
    const v = this.vehicles.get(id);
    return v ? { ...v } : null;
  }
  async updateVehicle(id: string, patch: Partial<VehicleRecord>) {
    const v = this.vehicles.get(id);
    if (v) Object.assign(v, patch);
  }
  async countUpcomingRidesForVehicle(vehicleId: string, now: Date) {
    return [...this.rides.values()].filter((r) => r.vehicleId === vehicleId && r.status === "published" && r.departureAt > now).length;
  }

  // ---- سفر ----
  async createRideChecked(r: RideRecord, rules: { minGapMs: number; maxActive: number; now: Date }): Promise<CreateRideOutcome> {
    const mine = [...this.rides.values()].filter((x) => x.driverId === r.driverId && x.status === "published" && x.departureAt > rules.now);
    if (mine.length >= rules.maxActive) return { ok: false, code: "TOO_MANY_ACTIVE" };
    if (mine.some((x) => Math.abs(x.departureAt.getTime() - r.departureAt.getTime()) < rules.minGapMs)) return { ok: false, code: "OVERLAP" };
    this.rides.set(r.id, { ...r });
    return { ok: true };
  }
  async getRide(id: string) {
    const r = this.rides.get(id);
    return r ? { ...r } : null;
  }
  async listRidesByDriver(driverId: string, limit: number) {
    return [...this.rides.values()].filter((r) => r.driverId === driverId).sort((a, b) => b.departureAt.getTime() - a.departureAt.getTime()).slice(0, limit).map((r) => ({ ...r }));
  }
  async transitionRide(id: string, from: RideStatus[], patch: Partial<RideRecord>) {
    const r = this.rides.get(id);
    if (!r || !from.includes(r.status)) return null;
    Object.assign(r, patch);
    return { ...r };
  }
  async updateRideDetails(id: string, patch: { fareToman?: number; notes?: string | null; pickupArea?: string | null; pickupDetails?: string | null; seatsTotal?: number }) {
    const r = this.rides.get(id);
    if (!r || r.status !== "published") return null;
    if (patch.seatsTotal !== undefined) {
      if (r.seatsAvailable !== r.seatsTotal) return null; // کسی صندلی گرفته؛ تغییر ظرفیت مجاز نیست
      r.seatsTotal = patch.seatsTotal;
      r.seatsAvailable = patch.seatsTotal;
    }
    if (patch.fareToman !== undefined) r.fareToman = patch.fareToman;
    if (patch.notes !== undefined) r.notes = patch.notes;
    if (patch.pickupArea !== undefined) r.pickupArea = patch.pickupArea;
    if (patch.pickupDetails !== undefined) r.pickupDetails = patch.pickupDetails;
    return { ...r };
  }

  // ---- جستجو و ذخیره ----
  async searchRides(f: RideSearchFilters, now: Date, offset: number, limit: number) {
    const norm = (x: string) => x.replace(/[\s\u200c]/g, "").toLowerCase();
    let list = [...this.rides.values()].filter((r) => {
      if (r.status !== "published" || r.departureAt <= now || r.seatsAvailable < f.minSeats) return false;
      if (this.users.get(r.driverId)?.status !== "active") return false;
      if (f.origin && !norm(r.originLabel).includes(norm(f.origin))) return false;
      if (f.dest && !norm(r.destLabel).includes(norm(f.dest))) return false;
      if (f.from && r.departureAt < f.from) return false;
      if (f.to && r.departureAt >= f.to) return false;
      if (f.minFare !== undefined && r.fareToman < f.minFare) return false;
      if (f.maxFare !== undefined && r.fareToman > f.maxFare) return false;
      if (f.category && this.vehicles.get(r.vehicleId)?.category !== f.category) return false;
      return true;
    });
    list.sort((a, b) => (f.sort === "cheapest" ? a.fareToman - b.fareToman : f.sort === "priciest" ? b.fareToman - a.fareToman : 0) || a.departureAt.getTime() - b.departureAt.getTime() || a.id.localeCompare(b.id));
    const total = list.length;
    list = list.slice(offset, offset + limit);
    const rows: RideSearchRow[] = list.map((r) => ({ ride: { ...r }, vehicle: this.vehicles.get(r.vehicleId) ? { ...this.vehicles.get(r.vehicleId)! } : null, driverName: this.users.get(r.driverId)?.displayName ?? null }));
    return { rows, total };
  }
  async saveRide(userId: string, rideId: string, at: Date) {
    const k = `${userId}:${rideId}`;
    if (!this.saved.has(k)) this.saved.set(k, at);
  }
  async unsaveRide(userId: string, rideId: string) {
    this.saved.delete(`${userId}:${rideId}`);
  }
  async isRideSaved(userId: string, rideId: string) {
    return this.saved.has(`${userId}:${rideId}`);
  }
  async listSavedRideIds(userId: string, limit: number) {
    return [...this.saved.entries()].filter(([k]) => k.startsWith(userId + ":")).sort((a, b) => b[1].getTime() - a[1].getTime()).slice(0, limit).map(([k]) => k.split(":")[1]!);
  }

  // ---- درخواست‌ها ----
  async createRequest(r: RideRequestRecord, rules: { maxPending: number; now: Date }) {
    const mine = [...this.requests.values()].filter((x) => x.passengerId === r.passengerId);
    if (mine.some((x) => x.rideId === r.rideId && (x.status === "pending" || x.status === "accepted"))) return { ok: false as const, code: "DUPLICATE" as const };
    if (mine.filter((x) => x.status === "pending" && x.expiresAt > rules.now).length >= rules.maxPending) return { ok: false as const, code: "TOO_MANY_PENDING" as const };
    this.requests.set(r.id, { ...r });
    return { ok: true as const };
  }
  async getRequest(id: string) {
    const r = this.requests.get(id);
    return r ? { ...r } : null;
  }
  async getActiveRequest(rideId: string, passengerId: string) {
    const r = [...this.requests.values()].find((x) => x.rideId === rideId && x.passengerId === passengerId && (x.status === "pending" || x.status === "accepted"));
    return r ? { ...r } : null;
  }
  async listRequestsForRide(rideId: string) {
    return [...this.requests.values()].filter((x) => x.rideId === rideId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((x) => ({ ...x }));
  }
  async listRequestsByPassenger(passengerId: string, limit: number) {
    return [...this.requests.values()].filter((x) => x.passengerId === passengerId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit).map((x) => ({ ...x }));
  }
  async listPendingRequestsForDriver(driverId: string, now: Date, limit: number) {
    return [...this.requests.values()]
      .filter((q) => q.status === "pending" && q.expiresAt > now && this.rides.get(q.rideId)?.driverId === driverId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((q) => ({ ...q }));
  }
  async acceptRequest(id: string, now: Date): Promise<AcceptOutcome> {
    const q = this.requests.get(id);
    if (!q) return { ok: false, code: "NOT_FOUND" };
    if (q.status !== "pending" || q.expiresAt <= now) return { ok: false, code: "ALREADY_DECIDED" };
    const ride = this.rides.get(q.rideId);
    if (!ride || ride.status !== "published" || ride.departureAt <= now) return { ok: false, code: "RIDE_CLOSED" };
    if (ride.seatsAvailable < q.seats) return { ok: false, code: "RIDE_FULL" };
    ride.seatsAvailable -= q.seats;
    q.status = "accepted";
    q.decidedAt = now;
    this.participants.set(`${q.rideId}:${q.passengerId}`, { rideId: q.rideId, userId: q.passengerId, seats: q.seats, status: "confirmed", joinedAt: now });
    return { ok: true, request: { ...q } };
  }
  async decidePending(id: string, to: "rejected" | "withdrawn", now: Date) {
    const q = this.requests.get(id);
    if (!q || q.status !== "pending") return null;
    q.status = to as RequestStatus;
    q.decidedAt = now;
    return { ...q };
  }
  async withdrawAccepted(id: string, passengerId: string, lateCancel: boolean, now: Date) {
    const q = this.requests.get(id);
    if (!q || q.passengerId !== passengerId || q.status !== "accepted") return null;
    q.status = "withdrawn";
    q.lateCancel = lateCancel;
    q.decidedAt = now;
    const p = this.participants.get(`${q.rideId}:${q.passengerId}`);
    if (p) p.status = "left";
    const ride = this.rides.get(q.rideId);
    if (ride) ride.seatsAvailable = Math.min(ride.seatsTotal, ride.seatsAvailable + q.seats);
    return { ...q };
  }
  async removeAccepted(id: string, now: Date) {
    const q = this.requests.get(id);
    if (!q || q.status !== "accepted") return null;
    q.status = "rejected";
    q.decidedAt = now;
    const p = this.participants.get(`${q.rideId}:${q.passengerId}`);
    if (p) p.status = "removed";
    const ride = this.rides.get(q.rideId);
    if (ride) ride.seatsAvailable = Math.min(ride.seatsTotal, ride.seatsAvailable + q.seats);
    return { ...q };
  }
  async cancelRequestsForRide(rideId: string, now: Date) {
    let n = 0;
    for (const q of this.requests.values()) {
      if (q.rideId === rideId && (q.status === "pending" || q.status === "accepted")) {
        q.status = "cancelled";
        q.decidedAt = now;
        n++;
      }
    }
    for (const p of this.participants.values()) if (p.rideId === rideId && p.status === "confirmed") p.status = "removed";
    return n;
  }
  async expirePendingBefore(now: Date) {
    let n = 0;
    for (const q of this.requests.values()) if (q.status === "pending" && q.expiresAt <= now) (q.status = "expired", (q.decidedAt = now), n++);
    return n;
  }
  async getParticipant(rideId: string, userId: string) {
    const p = this.participants.get(`${rideId}:${userId}`);
    return p ? { ...p } : null;
  }
  async listParticipants(rideId: string) {
    return [...this.participants.values()].filter((p) => p.rideId === rideId && p.status === "confirmed").map((p) => ({ ...p }));
  }

  // ---- اعلان‌ها ----
  async createNotification(n: NotificationRecord) {
    this.notifications.push({ ...n, data: { ...n.data } });
  }
  async listNotifications(userId: string, limit: number) {
    return this.notifications
      .map((n, i) => ({ n, i }))
      .filter(({ n }) => n.userId === userId)
      .sort((a, b) => b.n.createdAt.getTime() - a.n.createdAt.getTime() || b.i - a.i)
      .slice(0, limit)
      .map(({ n }) => ({ ...n, data: { ...n.data } }));
  }
  async countUnreadNotifications(userId: string) {
    return this.notifications.filter((n) => n.userId === userId && n.readAt === null).length;
  }
  async markNotificationsRead(userId: string, ids: string[] | null, now: Date) {
    let c = 0;
    for (const n of this.notifications) {
      if (n.userId === userId && n.readAt === null && (ids === null || ids.includes(n.id))) {
        n.readAt = now;
        c++;
      }
    }
    return c;
  }
  async deleteReadNotificationsBefore(date: Date) {
    const before = this.notifications.length;
    this.notifications = this.notifications.filter((n) => !(n.readAt !== null && n.createdAt < date));
    return before - this.notifications.length;
  }

  // ---- چت ----
  async createMessage(m: Omit<MessageRecord, "seq">) {
    const rec: MessageRecord = { ...m, seq: ++this.seqCounter };
    this.messages.push(rec);
    return { ...rec };
  }
  async listMessages(kind: ChatKind, targetId: string, o: { afterSeq?: number; beforeSeq?: number; limit: number }) {
    let rows = this.messages.filter((m) => m.kind === kind && m.targetId === targetId);
    if (o.afterSeq !== undefined) return rows.filter((m) => m.seq > o.afterSeq!).sort((a, b) => a.seq - b.seq).slice(0, o.limit).map((m) => ({ ...m }));
    if (o.beforeSeq !== undefined) rows = rows.filter((m) => m.seq < o.beforeSeq!);
    return rows.sort((a, b) => b.seq - a.seq).slice(0, o.limit).reverse().map((m) => ({ ...m }));
  }
  async latestMessage(kind: ChatKind, targetId: string) {
    const rows = this.messages.filter((m) => m.kind === kind && m.targetId === targetId);
    const last = rows.reduce<MessageRecord | null>((a, m) => (!a || m.seq > a.seq ? m : a), null);
    return last ? { ...last } : null;
  }
  private rk = (u: string, k: ChatKind, t: string) => `${u}:${k}:${t}`;
  async getReadSeq(userId: string, kind: ChatKind, targetId: string) {
    return this.reads.get(this.rk(userId, kind, targetId)) ?? 0;
  }
  async setReadSeq(userId: string, kind: ChatKind, targetId: string, seq: number) {
    const k = this.rk(userId, kind, targetId);
    this.reads.set(k, Math.max(this.reads.get(k) ?? 0, seq));
  }
  async countUnreadMessages(userId: string, kind: ChatKind, targetId: string) {
    const r = await this.getReadSeq(userId, kind, targetId);
    return this.messages.filter((m) => m.kind === kind && m.targetId === targetId && m.senderId !== userId && m.seq > r).length;
  }
  async deleteMessagesBefore(date: Date) {
    const n = this.messages.length;
    this.messages = this.messages.filter((m) => m.createdAt >= date);
    return n - this.messages.length;
  }

  // ---- گروه تاکسی ----
  private gk = (g: string, u: string) => `${g}:${u}`;
  private activeMemberships(userId: string) {
    return [...this.groupMembers.values()].filter((m) => m.userId === userId && (m.status === "requested" || m.status === "confirmed") && ["open", "ready", "ordered"].includes(this.groups.get(m.groupId)?.status ?? "")).length;
  }
  async createGroupLimited(g: GroupRecord, maxOpenPerCreator: number, now: Date) {
    const open = [...this.groups.values()].filter((x) => x.creatorId === g.creatorId && x.status === "open" && x.departureAt > now).length;
    if (open >= maxOpenPerCreator) return false;
    this.groups.set(g.id, { ...g });
    this.groupMembers.set(this.gk(g.id, g.creatorId), { groupId: g.id, userId: g.creatorId, status: "confirmed", createdAt: g.createdAt });
    return true;
  }
  async getGroup(id: string) {
    const g = this.groups.get(id);
    return g ? { ...g } : null;
  }
  async listOpenGroups(f: { origin?: string; dest?: string }, now: Date, limit: number) {
    const norm = (x: string) => x.replace(/[\s\u200c]/g, "").toLowerCase();
    return [...this.groups.values()]
      .filter((g) => g.status === "open" && g.departureAt > now && this.users.get(g.creatorId)?.status === "active")
      .filter((g) => (!f.origin || norm(g.originLabel).includes(norm(f.origin))) && (!f.dest || norm(g.destLabel).includes(norm(f.dest))))
      .sort((a, b) => a.departureAt.getTime() - b.departureAt.getTime())
      .slice(0, limit)
      .map((g) => ({ ...g }));
  }
  async listGroupsForUser(userId: string, limit: number) {
    const ids = new Set([...this.groupMembers.values()].filter((m) => m.userId === userId && (m.status === "requested" || m.status === "confirmed")).map((m) => m.groupId));
    return [...this.groups.values()].filter((g) => ids.has(g.id)).sort((a, b) => b.departureAt.getTime() - a.departureAt.getTime()).slice(0, limit).map((g) => ({ ...g }));
  }
  async listGroupMembers(groupId: string) {
    return [...this.groupMembers.values()].filter((m) => m.groupId === groupId).map((m) => ({ ...m }));
  }
  async getGroupMember(groupId: string, userId: string) {
    const m = this.groupMembers.get(this.gk(groupId, userId));
    return m ? { ...m } : null;
  }
  async requestJoinGroup(groupId: string, userId: string, now: Date, maxActiveMemberships: number): Promise<GroupJoinOutcome> {
    const g = this.groups.get(groupId);
    if (!g) return { ok: false, code: "NOT_FOUND" };
    if (g.status !== "open" || g.departureAt <= now) return { ok: false, code: "CLOSED" };
    const cur = this.groupMembers.get(this.gk(groupId, userId));
    if (cur && (cur.status === "requested" || cur.status === "confirmed")) return { ok: false, code: "ALREADY" };
    if (this.activeMemberships(userId) >= maxActiveMemberships) return { ok: false, code: "TOO_MANY" };
    this.groupMembers.set(this.gk(groupId, userId), { groupId, userId, status: "requested", createdAt: now });
    return { ok: true };
  }
  async acceptGroupMember(groupId: string, userId: string, now: Date): Promise<GroupAcceptOutcome> {
    const g = this.groups.get(groupId);
    if (!g) return { ok: false, code: "NOT_FOUND" };
    if (g.status !== "open" || g.departureAt <= now) return { ok: false, code: "CLOSED" };
    const m = this.groupMembers.get(this.gk(groupId, userId));
    if (!m || m.status !== "requested") return { ok: false, code: "NOT_REQUESTED" };
    const confirmed = [...this.groupMembers.values()].filter((x) => x.groupId === groupId && x.status === "confirmed").length;
    if (confirmed >= g.targetSize) return { ok: false, code: "GROUP_FULL" };
    m.status = "confirmed";
    return { ok: true };
  }
  async setGroupMemberStatus(groupId: string, userId: string, from: GroupMemberStatus[], to: "rejected" | "left") {
    const m = this.groupMembers.get(this.gk(groupId, userId));
    if (!m || !from.includes(m.status)) return false;
    m.status = to;
    return true;
  }
  async transitionGroup(id: string, from: GroupStatus[], patch: { status: GroupStatus; finalFareToman?: number | null }) {
    const g = this.groups.get(id);
    if (!g || !from.includes(g.status)) return null;
    g.status = patch.status;
    if (patch.finalFareToman !== undefined) g.finalFareToman = patch.finalFareToman;
    return { ...g };
  }

  // ---- moderation
  async createReview(r: ReviewRecord) {
    if (this.reviews.some((x) => x.rideId === r.rideId && x.reviewerId === r.reviewerId && x.revieweeId === r.revieweeId)) return false;
    this.reviews.push({ ...r });
    return true;
  }
  async getReview(id: string) {
    const r = this.reviews.find((x) => x.id === id);
    return r ? { ...r } : null;
  }
  async listReviewsAbout(userId: string, includeHidden: boolean, limit: number) {
    return this.reviews
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.revieweeId === userId && (includeHidden || r.status === "visible"))
      .sort((a, b) => b.r.createdAt.getTime() - a.r.createdAt.getTime() || b.i - a.i)
      .slice(0, limit)
      .map(({ r }) => ({ ...r }));
  }
  async listReviewsByRide(rideId: string) {
    return this.reviews.filter((r) => r.rideId === rideId).map((r) => ({ ...r }));
  }
  async setReviewStatus(id: string, status: ReviewStatus) {
    const r = this.reviews.find((x) => x.id === id);
    if (!r) return null;
    r.status = status;
    return { ...r };
  }
  async ratingSummary(userId: string) {
    const rows = this.reviews.filter((r) => r.revieweeId === userId && r.status === "visible");
    return { count: rows.length, avg: rows.length ? rows.reduce((n, r) => n + r.rating, 0) / rows.length : null };
  }
  async createReport(r: ReportRecord) {
    if (this.reports.some((x) => x.reporterId === r.reporterId && x.targetType === r.targetType && x.targetId === r.targetId && (x.status === "open" || x.status === "in_review"))) return false;
    this.reports.push({ ...r });
    return true;
  }
  async getReport(id: string) {
    const r = this.reports.find((x) => x.id === id);
    return r ? { ...r } : null;
  }
  async listReports(statuses: ReportStatus[] | null, limit: number) {
    return this.reports
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => !statuses || statuses.includes(r.status))
      .sort((a, b) => b.r.createdAt.getTime() - a.r.createdAt.getTime() || b.i - a.i)
      .slice(0, limit)
      .map(({ r }) => ({ ...r }));
  }
  async updateReport(id: string, from: ReportStatus[], patch: { status: ReportStatus; moderatorId: string; moderatorNotes: string | null; decidedAt: Date | null }) {
    const r = this.reports.find((x) => x.id === id);
    if (!r || !from.includes(r.status)) return null;
    Object.assign(r, patch);
    return { ...r };
  }
  async setUserSuspension(userId: string, status: "active" | "suspended", until: Date | null, _reason: string | null) {
    const u = this.users.get(userId);
    if (!u) return;
    u.status = status;
    u.suspendedUntil = status === "suspended" ? until : null;
  }
  async liftExpiredSuspensions(now: Date) {
    let n = 0;
    for (const u of this.users.values()) {
      if (u.status === "suspended" && u.suspendedUntil && u.suspendedUntil <= now) {
        u.status = "active";
        u.suspendedUntil = null;
        n++;
      }
    }
    return n;
  }
  async listAudit(limit: number) {
    return this.audit.map((e, i) => ({ e, i })).sort((a, b) => b.e.createdAt.getTime() - a.e.createdAt.getTime() || b.i - a.i).slice(0, limit).map(({ e }) => ({ ...e }));
  }

  // ---- لینک اشتراک سفر
  async createShareLimited(sh: RideShareRecord, maxActive: number, now: Date) {
    if ((await this.countActiveShares(sh.rideId, sh.userId, now)) >= maxActive) return false;
    this.shares.set(sh.id, { ...sh });
    return true;
  }
  async findShareByTokenHash(tokenHash: string) {
    const r = [...this.shares.values()].find((x) => x.tokenHash === tokenHash);
    return r ? { ...r } : null;
  }
  async countActiveShares(rideId: string, userId: string, now: Date) {
    return [...this.shares.values()].filter((x) => x.rideId === rideId && x.userId === userId && !x.revokedAt && x.expiresAt > now).length;
  }
  async revokeShares(rideId: string, userId: string, now: Date) {
    let n = 0;
    for (const x of this.shares.values()) {
      if (x.rideId === rideId && x.userId === userId && !x.revokedAt && x.expiresAt > now) {
        x.revokedAt = now;
        n++;
      }
    }
    return n;
  }
  async deleteSharesExpiredBefore(date: Date) {
    let n = 0;
    for (const [id, x] of this.shares) {
      if (x.expiresAt < date) {
        this.shares.delete(id);
        n++;
      }
    }
    return n;
  }

  // ---- حذف حساب
  async scheduleAccountDeletion(userId: string, requestedAt: Date, scheduledAt: Date) {
    this.deletions.set(userId, { userId, requestedAt, scheduledAt });
  }
  async getAccountDeletion(userId: string) {
    const d = this.deletions.get(userId);
    return d ? { ...d } : null;
  }
  async cancelAccountDeletion(userId: string) {
    return this.deletions.delete(userId);
  }
  async listDueAccountDeletions(now: Date, limit: number) {
    return [...this.deletions.values()].filter((d) => d.scheduledAt <= now).sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime()).slice(0, limit).map((d) => d.userId);
  }
  async listUserDocumentKeys(userId: string) {
    const subs = new Set([...this.submissions.values()].filter((s) => s.userId === userId).map((s) => s.id));
    return [...this.documents.values()].filter((d) => subs.has(d.submissionId)).map((d) => d.storageKey);
  }
  async listMessagesBySender(userId: string, limit: number) {
    return this.messages.filter((m) => m.senderId === userId).sort((a, b) => a.seq - b.seq).slice(0, limit).map((m) => ({ ...m }));
  }
  async listReviewsByReviewer(userId: string, limit: number) {
    return this.reviews.filter((r) => r.reviewerId === userId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).slice(0, limit).map((r) => ({ ...r }));
  }
  async listReportsByReporter(userId: string, limit: number) {
    return this.reports.filter((r) => r.reporterId === userId).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).slice(0, limit).map((r) => ({ ...r }));
  }
  async anonymizeUser(userId: string, anonPhoneHash: string, now: Date) {
    const u = this.users.get(userId);
    if (!u) return;
    const oldHash = u.phoneHash;
    u.phoneHash = anonPhoneHash;
    u.phoneEnc = "";
    u.displayName = "کاربر حذف‌شده";
    u.status = "deactivated";
    u.suspendedUntil = null;
    u.role = "student";
    this.challenges = this.challenges.filter((c) => c.phoneHash !== oldHash);
    for (const [id, s] of this.sessions) if (s.userId === userId) this.sessions.delete(id);
    this.profiles.delete(userId);
    const subs = new Set([...this.submissions.values()].filter((s) => s.userId === userId).map((s) => s.id));
    for (const [id, d] of this.documents) if (subs.has(d.submissionId)) this.documents.delete(id);
    for (const id of subs) this.submissions.delete(id);
    for (const v of this.vehicles.values()) if (v.ownerId === userId) Object.assign(v, { plateEnc: "", plateLast2: "--", status: "disabled" as const });
    for (const r of this.rides.values()) if (r.driverId === userId) Object.assign(r, { notes: null, pickupDetails: null });
    for (const q of this.requests.values()) {
      if (q.passengerId !== userId) continue;
      q.message = null;
      if (q.status === "pending") Object.assign(q, { status: "withdrawn" as const, decidedAt: now });
    }
    for (const g of this.groups.values()) if (g.creatorId === userId) g.notes = null;
    for (const m of this.groupMembers.values()) if (m.userId === userId && m.status === "requested") m.status = "left";
    for (const k of [...this.saved.keys()]) if (k.startsWith(`${userId}:`)) this.saved.delete(k);
    for (const k of [...this.reads.keys()]) if (k.startsWith(userId)) this.reads.delete(k);
    this.notifications = this.notifications.filter((n) => n.userId !== userId);
    this.messages = this.messages.filter((m) => m.senderId !== userId);
    for (const [id, sh] of this.shares) if (sh.userId === userId) this.shares.delete(id);
    this.deletions.delete(userId);
  }

  // ---- آمار ادمین
  async countCreatedByDay(series: StatSeries, since: Date) {
    const rows: Date[] =
      series === "users" ? [...this.users.values()].map((x) => x.createdAt)
      : series === "rides" ? [...this.rides.values()].map((x) => x.createdAt)
      : series === "requests" ? [...this.requests.values()].map((x) => x.createdAt)
      : this.reports.map((x) => x.createdAt);
    const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" });
    const out = new Map<string, number>();
    for (const d of rows) {
      if (d < since) continue;
      const k = fmt.format(d);
      out.set(k, (out.get(k) ?? 0) + 1);
    }
    return [...out.entries()].map(([day, n]) => ({ day, n }));
  }
  async countByStatus(group: StatGroup) {
    const items: string[] =
      group === "users" ? [...this.users.values()].map((x) => x.status)
      : group === "verification" ? [...this.profiles.values()].map((x) => x.verificationState)
      : group === "rides" ? [...this.rides.values()].map((x) => x.status)
      : group === "requests" ? [...this.requests.values()].map((x) => x.status)
      : group === "reports" ? this.reports.map((x) => x.status)
      : group === "groups" ? [...this.groups.values()].map((x) => x.status)
      : this.reviews.map((x) => x.status);
    const out: Record<string, number> = {};
    for (const k of items) out[k] = (out[k] ?? 0) + 1;
    return out;
  }
}
