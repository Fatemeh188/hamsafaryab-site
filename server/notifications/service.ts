import { uuidv7 } from "../lib/uuid7";
import { isUuid } from "../../lib/validation";
import type { Container } from "../auth/context";
import type { NotificationKind, NotificationRecord } from "../auth/ports";

/** اعلان بهترین‌تلاش است: خطا هرگز عمل اصلی (تأیید، لغو، …) را خراب نمی‌کند. */
export async function notify(c: Container, userId: string, kind: NotificationKind, data: Record<string, string> = {}): Promise<void> {
  try {
    const now = c.now();
    const safe: Record<string, string> = {};
    for (const [k, v] of Object.entries(data)) safe[k] = String(v).slice(0, 120);
    await c.store.createNotification({ id: uuidv7(now.getTime()), userId, kind, data: safe, readAt: null, createdAt: now });
  } catch {
    c.log.error("notification.create_failed", { kind });
  }
}

export interface NotificationView {
  id: string;
  kind: NotificationKind;
  text: string;
  href: string | null;
  read: boolean;
  createdAt: string;
}

const route = (d: Record<string, string>) => d.route ?? "سفر";

function render(n: NotificationRecord): { text: string; href: string | null } {
  const d = n.data;
  const ride = d.rideId && isUuid(d.rideId) ? `/rides/${d.rideId}` : null;
  const group = d.groupId && isUuid(d.groupId) ? `/groups/${d.groupId}` : null;
  switch (n.kind) {
    case "request_received":
      return { text: `${d.name ?? "یک مسافر"} برای سفر ${route(d)} درخواست داده است.`, href: ride };
    case "request_accepted":
      return { text: `درخواست شما برای سفر ${route(d)} تأیید شد.`, href: ride };
    case "request_rejected":
      return { text: `درخواست شما برای سفر ${route(d)} رد شد.${d.reason ? ` دلیل: ${d.reason}` : ""}`, href: "/requests" };
    case "request_removed":
      return { text: `راننده‌ی سفر ${route(d)} شما را از این سفر برداشت.${d.reason ? ` دلیل: ${d.reason}` : ""}`, href: "/requests" };
    case "request_withdrawn":
      return { text: `${d.name ?? "یک مسافر"} درخواست خود را برای سفر ${route(d)} لغو کرد.`, href: ride };
    case "ride_cancelled":
      return { text: `سفر ${route(d)} توسط راننده لغو شد.`, href: "/requests" };
    case "group_join_request":
      return { text: `${d.name ?? "یک نفر"} می‌خواهد به گروه تاکسی ${route(d)} بپیوندد.`, href: group };
    case "group_accepted":
      return { text: `عضویت شما در گروه تاکسی ${route(d)} تأیید شد.`, href: group };
    case "group_rejected":
      return { text: `درخواست شما برای گروه تاکسی ${route(d)} رد شد.`, href: "/groups" };
    case "group_cancelled":
      return { text: `گروه تاکسی ${route(d)} لغو شد.`, href: "/groups" };
    case "review_received":
      return { text: `برای سفر ${route(d)} نظر تازه‌ای درباره‌ی شما ثبت شد.`, href: "/profile" };
    case "account_deletion_cancelled":
      return { text: "حذف حساب شما انجام نشد چون هنوز سفر یا گروه فعال دارید. پس از پایان یا لغو آن‌ها می‌توانید دوباره درخواست بدهید.", href: "/profile/account" };
    case "report_resolved":
      return { text: "گزارش شما بررسی شد. از همراهی‌تان سپاسگزاریم.", href: null };
    case "verification_approved":
      return { text: "دانشجو بودن شما تأیید شد؛ اکنون می‌توانید سفر ثبت کنید و درخواست بدهید.", href: "/dashboard" };
    case "verification_rejected":
      return { text: "مدارک دانشجویی شما تأیید نشد. جزئیات را ببینید و دوباره ارسال کنید.", href: "/verification" };
    case "verification_needs_correction":
      return { text: "مدارک دانشجویی شما نیاز به اصلاح دارد.", href: "/verification" };
  }
}

export async function listMyNotifications(c: Container, userId: string, limit = 30): Promise<{ notifications: NotificationView[]; unread: number }> {
  const [rows, unread] = await Promise.all([c.store.listNotifications(userId, limit), c.store.countUnreadNotifications(userId)]);
  return {
    unread,
    notifications: rows.map((n) => ({ id: n.id, kind: n.kind, ...render(n), read: n.readAt !== null, createdAt: n.createdAt.toISOString() })),
  };
}

export const unreadCount = (c: Container, userId: string) => c.store.countUnreadNotifications(userId);

/** ids = «all» یا فهرست شناسه؛ فقط اعلان‌های خود کاربر تغییر می‌کند (شناسه‌ی دیگران بی‌اثر) */
export async function markRead(c: Container, userId: string, ids: unknown): Promise<{ ok: true; marked: number } | { ok: false }> {
  if (ids === "all") return { ok: true, marked: await c.store.markNotificationsRead(userId, null, c.now()) };
  if (!Array.isArray(ids) || ids.length > 100 || !ids.every(isUuid)) return { ok: false };
  return { ok: true, marked: await c.store.markNotificationsRead(userId, ids as string[], c.now()) };
}
