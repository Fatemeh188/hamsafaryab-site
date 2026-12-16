import { uuidv7 } from "../lib/uuid7";
import { isUuid } from "../../lib/validation";
import { parseIntLike, validateDeparture, validateFare, validateNotes, validatePlaceLabel } from "../../lib/validation/rides";
import type { Container } from "../auth/context";
import type { GroupMemberRecord, GroupRecord, GroupStatus, UserRecord } from "../auth/ports";
import { firstName } from "../rides/public";
import { notify } from "../notifications/service";

export const GROUP_POLICY = {
  minSize: 2,
  maxSize: 4,
  maxOpenPerCreator: 3,
  createsPerDay: 5,
  joinsPerDay: 20,
  maxActiveMemberships: 5,
} as const;

const routeOf = (g: { originLabel: string; destLabel: string }) => `${g.originLabel} ← ${g.destLabel}`;

export interface GroupMemberView {
  userId: string | null; // فقط برای خود کاربر پر می‌شود
  firstName: string;
  university: string | null;
  status: GroupMemberRecord["status"];
  isCreator: boolean;
}

export interface GroupView {
  id: string;
  originLabel: string;
  destLabel: string;
  departureAt: string;
  targetSize: number;
  confirmedCount: number;
  status: GroupStatus;
  notes: string | null;
  creatorFirstName: string;
  creatorUniversity: string | null;
  finalFareToman: number | null;
  /** سهم هر عضو = ceil(کرایه ÷ اعضای تأییدشده) — فقط نمایشی؛ اپ پرداخت نمی‌کند */
  shareToman: number | null;
  viewer: { role: "creator" | "member" | "requested" | "none"; canJoin: boolean };
  /** اعضای تأییدشده فقط برای سازنده و اعضا؛ درخواست‌های در انتظار فقط برای سازنده */
  members: GroupMemberView[] | null;
  requests: Array<{ userId: string; firstName: string; university: string | null }> | null;
}

async function personOf(c: Container, userId: string) {
  const [u, p] = await Promise.all([c.store.findUserById(userId), c.store.getProfile(userId)]);
  const uni = p ? await c.store.getUniversity(p.universityId) : null;
  return { firstName: firstName(u?.displayName ?? null), university: uni?.nameFa ?? null, active: u?.status === "active" };
}

async function toView(c: Container, g: GroupRecord, viewerId: string | null): Promise<GroupView> {
  const now = c.now();
  const members = await c.store.listGroupMembers(g.id);
  const confirmed = members.filter((m) => m.status === "confirmed");
  const mine = viewerId ? members.find((m) => m.userId === viewerId) : undefined;
  const isCreator = viewerId === g.creatorId;
  const role: GroupView["viewer"]["role"] = isCreator ? "creator" : mine?.status === "confirmed" ? "member" : mine?.status === "requested" ? "requested" : "none";
  const creator = await personOf(c, g.creatorId);
  const canSee = role === "creator" || role === "member";

  let memberViews: GroupMemberView[] | null = null;
  if (canSee) {
    memberViews = [];
    for (const m of confirmed) {
      const p = await personOf(c, m.userId);
      memberViews.push({ userId: m.userId === viewerId ? m.userId : null, firstName: p.firstName, university: p.university, status: m.status, isCreator: m.userId === g.creatorId });
    }
  }
  let requests: GroupView["requests"] = null;
  if (isCreator) {
    requests = [];
    for (const m of members.filter((x) => x.status === "requested")) {
      const p = await personOf(c, m.userId);
      requests.push({ userId: m.userId, firstName: p.firstName, university: p.university });
    }
  }
  const open = g.status === "open" && g.departureAt > now;
  return {
    id: g.id,
    originLabel: g.originLabel,
    destLabel: g.destLabel,
    departureAt: g.departureAt.toISOString(),
    targetSize: g.targetSize,
    confirmedCount: confirmed.length,
    status: g.status,
    notes: g.notes,
    creatorFirstName: creator.firstName,
    creatorUniversity: creator.university,
    finalFareToman: g.finalFareToman,
    shareToman: g.finalFareToman && confirmed.length > 0 ? Math.ceil(g.finalFareToman / confirmed.length) : null,
    viewer: { role, canJoin: !!viewerId && role === "none" && open && confirmed.length < g.targetSize },
    members: memberViews,
    requests,
  };
}

export type GroupResult<T> = { ok: true; value: T } | { ok: false; code: string; fields?: Record<string, string> };
const fail = (code: string, fields?: Record<string, string>): { ok: false; code: string; fields?: Record<string, string> } => ({ ok: false, code, ...(fields ? { fields } : {}) });

async function requireVerified(c: Container, user: UserRecord): Promise<string | null> {
  if (user.status !== "active") return "ACCOUNT_INACTIVE";
  const prof = await c.store.getProfile(user.id);
  return prof?.verificationState === "approved" ? null : "NOT_VERIFIED";
}

export async function createGroup(c: Container, user: UserRecord, input: unknown): Promise<GroupResult<GroupView>> {
  const bad = await requireVerified(c, user);
  if (bad) return fail(bad);
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const now = c.now();
  const fields: Record<string, string> = {};
  const origin = validatePlaceLabel(b.originLabel, "مبدأ");
  const dest = validatePlaceLabel(b.destLabel, "مقصد");
  const dep = validateDeparture({ date: b.date, time: b.time }, now);
  const size = parseIntLike(b.targetSize);
  const notes = validateNotes(b.notes, 300);
  if (!origin.ok) fields.originLabel = origin.error;
  if (!dest.ok) fields.destLabel = dest.error;
  if (!dep.ok) fields.departure = dep.error;
  if (size === null || size < GROUP_POLICY.minSize || size > GROUP_POLICY.maxSize) fields.targetSize = `اندازه‌ی گروه باید بین ${GROUP_POLICY.minSize} تا ${GROUP_POLICY.maxSize} نفر باشد`;
  if (!notes.ok) fields.notes = notes.error;
  if (!origin.ok || !dest.ok || !dep.ok || size === null || !notes.ok || Object.keys(fields).length > 0) return fail("VALIDATION", fields);
  if ((await c.limiter.hit(`group:create:${user.id}`, GROUP_POLICY.createsPerDay, 86_400)).allowed === false) return fail("RATE_LIMITED");

  const g: GroupRecord = { id: uuidv7(now.getTime()), creatorId: user.id, originLabel: origin.value, destLabel: dest.value, departureAt: dep.value, targetSize: size, status: "open", finalFareToman: null, notes: notes.value, createdAt: now };
  if (!(await c.store.createGroupLimited(g, GROUP_POLICY.maxOpenPerCreator, now))) return fail("TOO_MANY_GROUPS");
  return { ok: true, value: await toView(c, g, user.id) };
}

export async function listOpenGroups(c: Container, viewer: UserRecord | null, q: { origin?: string; dest?: string }): Promise<GroupView[]> {
  const clean = (v?: string) => (v && v.trim().length > 0 ? v.trim().slice(0, 60) : undefined);
  const rows = await c.store.listOpenGroups({ origin: clean(q.origin), dest: clean(q.dest) }, c.now(), 30);
  return Promise.all(rows.map((g) => toView(c, g, viewer?.id ?? null)));
}

export async function listMyGroups(c: Container, userId: string): Promise<GroupView[]> {
  return Promise.all((await c.store.listGroupsForUser(userId, 30)).map((g) => toView(c, g, userId)));
}

/** جزئیات گروه: برای گروه‌های باز عمومی؛ غیرباز فقط برای سازنده/اعضا/درخواست‌دهنده‌ها، وگرنه ۴۰۴ */
export async function getGroupDetail(c: Container, viewerId: string | null, id: string): Promise<GroupView | null> {
  if (!isUuid(id)) return null;
  const g = await c.store.getGroup(id);
  if (!g) return null;
  const view = await toView(c, g, viewerId);
  const involved = view.viewer.role !== "none";
  if (!involved && (g.status !== "open" || g.departureAt <= c.now())) return null;
  return view;
}

export async function joinGroup(c: Container, user: UserRecord, id: string): Promise<GroupResult<null>> {
  const bad = await requireVerified(c, user);
  if (bad) return fail(bad);
  if (!isUuid(id)) return fail("NOT_FOUND");
  const g = await c.store.getGroup(id);
  if (!g) return fail("NOT_FOUND");
  if (g.creatorId === user.id) return fail("OWN_GROUP");
  if (!(await c.limiter.hit(`group:join:${user.id}`, GROUP_POLICY.joinsPerDay, 86_400)).allowed) return fail("RATE_LIMITED");
  const out = await c.store.requestJoinGroup(id, user.id, c.now(), GROUP_POLICY.maxActiveMemberships);
  if (!out.ok) return fail(out.code === "CLOSED" ? "NOT_FOUND" : out.code);
  await notify(c, g.creatorId, "group_join_request", { groupId: g.id, route: routeOf(g), name: firstName(user.displayName) });
  return { ok: true, value: null };
}

/** تأیید/رد درخواست عضو — فقط سازنده؛ غیرسازنده ⇒ NOT_FOUND */
export async function decideMember(c: Container, user: UserRecord, groupId: string, memberId: string, decision: "accept" | "reject"): Promise<GroupResult<null>> {
  if (!isUuid(groupId) || !isUuid(memberId)) return fail("NOT_FOUND");
  const g = await c.store.getGroup(groupId);
  if (!g || g.creatorId !== user.id) return fail("NOT_FOUND");
  if (decision === "accept") {
    const out = await c.store.acceptGroupMember(groupId, memberId, c.now());
    if (!out.ok) return fail(out.code === "CLOSED" ? "GROUP_CLOSED" : out.code);
    await notify(c, memberId, "group_accepted", { groupId, route: routeOf(g) });
    return { ok: true, value: null };
  }
  if (!(await c.store.setGroupMemberStatus(groupId, memberId, ["requested"], "rejected"))) return fail("NOT_REQUESTED");
  await notify(c, memberId, "group_rejected", { groupId, route: routeOf(g) });
  return { ok: true, value: null };
}

/** ترک گروه یا پس‌گرفتن درخواست — سازنده نمی‌تواند ترک کند (باید لغو کند) */
export async function leaveGroup(c: Container, user: UserRecord, groupId: string): Promise<GroupResult<null>> {
  if (!isUuid(groupId)) return fail("NOT_FOUND");
  const g = await c.store.getGroup(groupId);
  if (!g) return fail("NOT_FOUND");
  if (g.creatorId === user.id) return fail("CREATOR_CANNOT_LEAVE");
  if (!(await c.store.setGroupMemberStatus(groupId, user.id, ["requested", "confirmed"], "left"))) return fail("NOT_FOUND");
  return { ok: true, value: null };
}

const NEXT: Record<GroupStatus, GroupStatus[]> = { open: ["ready", "cancelled"], ready: ["ordered", "open", "cancelled"], ordered: ["completed", "cancelled"], completed: [], cancelled: [] };

/** تغییر وضعیت گروه توسط سازنده؛ completed کرایه‌ی نهایی می‌خواهد. اپ هیچ تاکسی‌ای سفارش نمی‌دهد. */
export async function updateGroupStatus(c: Container, user: UserRecord, groupId: string, input: unknown): Promise<GroupResult<GroupView>> {
  if (!isUuid(groupId)) return fail("NOT_FOUND");
  const g = await c.store.getGroup(groupId);
  if (!g || g.creatorId !== user.id) return fail("NOT_FOUND");
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const to = b.status;
  if (typeof to !== "string" || !(to in NEXT)) return fail("VALIDATION", { status: "وضعیت نامعتبر است" });
  const target = to as GroupStatus;
  if (!NEXT[g.status].includes(target)) return fail("INVALID_TRANSITION");

  let fare: number | null | undefined;
  if (target === "completed") {
    const f = validateFare(b.finalFareToman);
    if (!f.ok) return fail("VALIDATION", { finalFareToman: f.error });
    fare = f.value;
  }
  if (target === "ready") {
    const confirmed = (await c.store.listGroupMembers(groupId)).filter((m) => m.status === "confirmed").length;
    if (confirmed < GROUP_POLICY.minSize) return fail("NOT_ENOUGH_MEMBERS");
  }
  const upd = await c.store.transitionGroup(groupId, NEXT_FROM(target), { status: target, ...(fare !== undefined ? { finalFareToman: fare } : {}) });
  if (!upd) return fail("INVALID_TRANSITION");
  if (target === "cancelled") {
    for (const m of await c.store.listGroupMembers(groupId)) if (m.userId !== user.id && (m.status === "confirmed" || m.status === "requested")) await notify(c, m.userId, "group_cancelled", { groupId, route: routeOf(g) });
  }
  return { ok: true, value: await toView(c, upd, user.id) };
}
// وضعیت‌های مبدأ مجاز برای رسیدن به هدف (هم‌ارز NEXT معکوس)
function NEXT_FROM(target: GroupStatus): GroupStatus[] {
  return (Object.keys(NEXT) as GroupStatus[]).filter((from) => NEXT[from].includes(target));
}
