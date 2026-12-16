import type { Container } from "./auth/context";
import { processDueDeletions } from "./account/service";

const DAY = 86_400_000;

/** پاک‌سازی دوره‌ای (کرون روزانه): OTPهای قدیمی، نشست‌های منقضی، مدارک احراز پس از مهلت نگه‌داری. idempotent. */
export async function runCleanup(c: Container): Promise<{ otp: number; sessions: number; documents: number; requests: number; notifications: number; messages: number; suspensionsLifted: number; shares: number; accountsDeleted: number; accountDeletionsCancelled: number; accountDeletionsFailed: number }> {
  const now = c.now();
  const otp = await c.store.deleteOtpChallengesBefore(new Date(now.getTime() - DAY));
  const sessions = await c.store.deleteSessionsExpiredBefore(new Date(now.getTime() - 7 * DAY));

  const requests = await c.store.expirePendingBefore(now);

  const notifications = await c.store.deleteReadNotificationsBefore(new Date(now.getTime() - 90 * DAY));

  const messages = await c.store.deleteMessagesBefore(new Date(now.getTime() - 180 * DAY));

  let documents = 0;
  for (;;) {
    const batch = await c.store.listPurgeableDocuments(now, 50);
    if (batch.length === 0) break;
    const removed: string[] = [];
    for (const d of batch) {
      try {
        await c.storage.delete(d.storageKey);
        removed.push(d.id);
      } catch {
        c.log.error("cleanup.delete_failed", { documentId: d.id });
      }
    }
    if (removed.length === 0) break; // از حلقه‌ی بی‌پایان در خطای ذخیره‌ساز جلوگیری می‌شود
    await c.store.deleteDocuments(removed);
    documents += removed.length;
    if (batch.length < 50) break;
  }
  const suspensionsLifted = await c.store.liftExpiredSuspensions(now);
  // لینک‌های اشتراک سفر: ۷ روز پس از انقضا پاک می‌شوند
  const shares = await c.store.deleteSharesExpiredBefore(new Date(now.getTime() - 7 * DAY));
  // حذف حساب‌هایی که مهلت ۷ روزه‌شان تمام شده
  const acc = await processDueDeletions(c);
  return { otp, sessions, documents, requests, notifications, messages, suspensionsLifted, shares, accountsDeleted: acc.deleted, accountDeletionsCancelled: acc.cancelled, accountDeletionsFailed: acc.failed };
}
