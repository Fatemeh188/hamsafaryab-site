import { uuidv7 } from "../lib/uuid7";
import { isUuid } from "../../lib/validation";
import { validateNotes } from "../../lib/validation/rides";
import type { Container } from "../auth/context";
import type { ChatKind, MessageRecord, UserRecord } from "../auth/ports";
import { firstName } from "../rides/public";

export const CHAT_POLICY = {
  maxBody: 1000,
  perMinute: 20,
  perDay: 500,
  pageSize: 30,
  /** پس از حرکت، تا این مدت هنوز می‌شود پیام داد (هماهنگی محل پیاده شدن و …) */
  graceHoursAfterDeparture: 24,
  retentionDays: 180,
} as const;

/** شناسه‌ی گفتگو در URL: `r-<uuid>` برای سفر، `g-<uuid>` برای گروه تاکسی */
export function parseConversationId(cid: string): { kind: ChatKind; targetId: string } | null {
  const m = /^([rg])-([0-9a-f-]{36})$/i.exec(cid);
  if (!m || !isUuid(m[2]!)) return null;
  return { kind: m[1]!.toLowerCase() === "r" ? "ride" : "group", targetId: m[2]!.toLowerCase() };
}
export const conversationId = (kind: ChatKind, targetId: string) => `${kind === "ride" ? "r" : "g"}-${targetId}`;

interface Access {
  title: string;
  /** پیام فرستاده می‌شود؟ (گفتگوی بسته‌شده فقط‌خواندنی است) */
  open: boolean;
  members: Map<string, string>; // userId → نام کوچک
  departureAt: Date;
}

/**
 * مجوز گفتگو — تنها نقطه‌ی تصمیم. غیرعضو ⇒ null (همیشه ۴۰۴، نه ۴۰۳).
 * ride: راننده + مشارکت‌کنندگان confirmed؛ group: اعضای confirmed.
 */
async function access(c: Container, userId: string, kind: ChatKind, targetId: string): Promise<Access | null> {
  const now = c.now();
  const names = async (ids: string[]) => {
    const out = new Map<string, string>();
    for (const id of ids) out.set(id, firstName((await c.store.findUserById(id))?.displayName ?? null));
    return out;
  };
  if (kind === "ride") {
    const ride = await c.store.getRide(targetId);
    if (!ride || ride.status === "draft") return null;
    const parts = (await c.store.listParticipants(targetId)).filter((p) => p.status === "confirmed").map((p) => p.userId);
    const ids = [ride.driverId, ...parts];
    if (!ids.includes(userId)) return null;
    const open = ride.status !== "cancelled" && now.getTime() < ride.departureAt.getTime() + CHAT_POLICY.graceHoursAfterDeparture * 3_600_000;
    return { title: `${ride.originLabel} ← ${ride.destLabel}`, open, members: await names(ids), departureAt: ride.departureAt };
  }
  const g = await c.store.getGroup(targetId);
  if (!g) return null;
  const ids = (await c.store.listGroupMembers(targetId)).filter((m) => m.status === "confirmed").map((m) => m.userId);
  if (!ids.includes(userId)) return null;
  const open = g.status !== "cancelled" && now.getTime() < g.departureAt.getTime() + CHAT_POLICY.graceHoursAfterDeparture * 3_600_000;
  return { title: `${g.originLabel} ← ${g.destLabel}`, open, members: await names(ids), departureAt: g.departureAt };
}

export interface MessageView {
  id: string;
  seq: number;
  mine: boolean;
  senderName: string;
  body: string;
  createdAt: string;
}

const toView = (m: MessageRecord, userId: string, names: Map<string, string>): MessageView => ({
  id: m.id,
  seq: m.seq,
  mine: m.senderId === userId,
  senderName: names.get(m.senderId) ?? "عضو سابق",
  body: m.body,
  createdAt: m.createdAt.toISOString(),
});

export interface ConversationSummary {
  id: string;
  kind: ChatKind;
  title: string;
  open: boolean;
  departureAt: string;
  memberCount: number;
  unread: number;
  last: { body: string; mine: boolean; createdAt: string } | null;
}

export async function listConversations(c: Container, userId: string): Promise<ConversationSummary[]> {
  const targets = new Map<string, { kind: ChatKind; targetId: string }>();
  const add = (kind: ChatKind, targetId: string) => targets.set(`${kind}:${targetId}`, { kind, targetId });
  for (const r of await c.store.listRidesByDriver(userId, 30)) if (r.status === "published" || r.status === "completed") add("ride", r.id);
  for (const q of await c.store.listRequestsByPassenger(userId, 50)) if (q.status === "accepted") add("ride", q.rideId);
  for (const g of await c.store.listGroupsForUser(userId, 30)) add("group", g.id);

  const out: ConversationSummary[] = [];
  for (const { kind, targetId } of targets.values()) {
    const a = await access(c, userId, kind, targetId);
    if (!a) continue;
    const [last, unread] = await Promise.all([c.store.latestMessage(kind, targetId), c.store.countUnreadMessages(userId, kind, targetId)]);
    out.push({
      id: conversationId(kind, targetId),
      kind,
      title: a.title,
      open: a.open,
      departureAt: a.departureAt.toISOString(),
      memberCount: a.members.size,
      unread,
      last: last ? { body: last.body.slice(0, 80), mine: last.senderId === userId, createdAt: last.createdAt.toISOString() } : null,
    });
  }
  // گفتگوهای دارای پیام تازه‌تر اول؛ بقیه بر اساس زمان حرکت
  out.sort((x, y) => (y.last?.createdAt ?? y.departureAt).localeCompare(x.last?.createdAt ?? x.departureAt));
  return out.slice(0, 50);
}

export async function unreadMessageTotal(c: Container, userId: string): Promise<number> {
  return (await listConversations(c, userId)).reduce((n, x) => n + x.unread, 0);
}

export type ReadResult = { ok: true; title: string; open: boolean; members: string[]; messages: MessageView[]; lastSeq: number; hasMore: boolean } | { ok: false; code: "NOT_FOUND" };

/** afterSeq: فقط جدیدتر (polling)؛ beforeSeq: صفحه‌ی قدیمی‌تر؛ هیچ‌کدام: آخرین پیام‌ها */
export async function readMessages(c: Container, user: UserRecord, cid: string, o: { afterSeq?: number; beforeSeq?: number } = {}): Promise<ReadResult> {
  const p = parseConversationId(cid);
  if (!p) return { ok: false, code: "NOT_FOUND" };
  const a = await access(c, user.id, p.kind, p.targetId);
  if (!a) return { ok: false, code: "NOT_FOUND" };
  const rows = await c.store.listMessages(p.kind, p.targetId, { ...o, limit: CHAT_POLICY.pageSize + 1 });
  // برای «قدیمی‌تر»/«آخرین‌ها» یک ردیف اضافه یعنی صفحه‌ی بعدی هست
  const hasMore = o.afterSeq === undefined && rows.length > CHAT_POLICY.pageSize;
  const page = o.afterSeq === undefined && hasMore ? rows.slice(1) : rows.slice(0, CHAT_POLICY.pageSize);
  return {
    ok: true,
    title: a.title,
    open: a.open,
    members: [...a.members.values()],
    messages: page.map((m) => toView(m, user.id, a.members)),
    lastSeq: page.reduce((mx, m) => Math.max(mx, m.seq), o.afterSeq ?? 0),
    hasMore,
  };
}

export type SendResult =
  | { ok: true; message: MessageView }
  | { ok: false; code: "NOT_FOUND" | "CLOSED" | "RATE_LIMITED" | "ACCOUNT_INACTIVE" }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> };

export async function sendMessage(c: Container, user: UserRecord, cid: string, input: unknown): Promise<SendResult> {
  const p = parseConversationId(cid);
  if (!p) return { ok: false, code: "NOT_FOUND" };
  if (user.status !== "active") return { ok: false, code: "ACCOUNT_INACTIVE" };
  const a = await access(c, user.id, p.kind, p.targetId);
  if (!a) return { ok: false, code: "NOT_FOUND" };
  if (!a.open) return { ok: false, code: "CLOSED" };

  const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>).body : undefined;
  const v = validateNotes(raw, CHAT_POLICY.maxBody, "پیام");
  if (!v.ok) return { ok: false, code: "VALIDATION", fields: { body: v.error } };
  if (v.value === null) return { ok: false, code: "VALIDATION", fields: { body: "پیام نمی‌تواند خالی باشد" } };

  const m = await c.limiter.hit(`chat:min:${user.id}`, CHAT_POLICY.perMinute, 60);
  const d = m.allowed ? await c.limiter.hit(`chat:day:${user.id}`, CHAT_POLICY.perDay, 86_400) : m;
  if (!m.allowed || !d.allowed) return { ok: false, code: "RATE_LIMITED" };

  const now = c.now();
  const rec = await c.store.createMessage({ id: uuidv7(now.getTime()), kind: p.kind, targetId: p.targetId, senderId: user.id, body: v.value, createdAt: now });
  // فرستنده پیام خودش را خوانده است
  await c.store.setReadSeq(user.id, p.kind, p.targetId, rec.seq);
  return { ok: true, message: toView(rec, user.id, a.members) };
}

export async function markConversationRead(c: Container, userId: string, cid: string, upToSeq: unknown): Promise<boolean> {
  const p = parseConversationId(cid);
  if (!p) return false;
  if (!(await access(c, userId, p.kind, p.targetId))) return false;
  const seq = typeof upToSeq === "number" && Number.isInteger(upToSeq) && upToSeq >= 0 && upToSeq < 2 ** 52 ? upToSeq : null;
  if (seq === null) return false;
  // نمی‌شود فراتر از آخرین پیام واقعی علامت زد (مقدار جعلی بزرگ همه‌ی پیام‌های آینده را «خوانده» نمی‌کند)
  const last = await c.store.latestMessage(p.kind, p.targetId);
  await c.store.setReadSeq(userId, p.kind, p.targetId, Math.min(seq, last?.seq ?? 0));
  return true;
}
