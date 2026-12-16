import { notify } from "../notifications/service";
import { uuidv7 } from "../lib/uuid7";
import { sanitizeImage, ImageError } from "../images/sanitize";
import type { Container } from "../auth/context";
import { PendingExistsError, type DocumentRecord, type SubmissionRecord, type UserRecord } from "../auth/ports";
import { isUuid } from "../../lib/validation";

export const VERIFICATION_POLICY = { maxFiles: 2, submissionsPerDay: 5, retainDaysAfterDecision: 30, signedUrlTtlSec: 60 } as const;
const DAY = 86_400_000;

export type SubmitResult =
  | { ok: true; submissionId: string }
  | { ok: false; code: "PROFILE_REQUIRED" | "ALREADY_VERIFIED" | "ALREADY_PENDING" | "RATE_LIMITED" | "NO_FILES" | "TOO_MANY_FILES" }
  | { ok: false; code: "IMAGE_INVALID"; message: string };

/** ارسال مدارک (عکس کارت دانشجویی). تصویر بازرمزگذاری و در bucket خصوصی ذخیره می‌شود؛ URL عمومی وجود ندارد. */
export async function submitVerification(c: Container, userId: string, files: Buffer[]): Promise<SubmitResult> {
  if (files.length === 0) return { ok: false, code: "NO_FILES" };
  if (files.length > VERIFICATION_POLICY.maxFiles) return { ok: false, code: "TOO_MANY_FILES" };

  const profile = await c.store.getProfile(userId);
  if (!profile) return { ok: false, code: "PROFILE_REQUIRED" };
  if (profile.verificationState === "approved") return { ok: false, code: "ALREADY_VERIFIED" };
  if (profile.verificationState === "pending") return { ok: false, code: "ALREADY_PENDING" };

  const lim = await c.limiter.hit(`verify:submit:${userId}`, VERIFICATION_POLICY.submissionsPerDay, 86_400);
  if (!lim.allowed) return { ok: false, code: "RATE_LIMITED" };

  const cleaned = [];
  for (const f of files) {
    try {
      cleaned.push(await sanitizeImage(f));
    } catch (e) {
      if (e instanceof ImageError) return { ok: false, code: "IMAGE_INVALID", message: e.message };
      throw e;
    }
  }

  const now = c.now();
  const submissionId = uuidv7(now.getTime());
  const docs: DocumentRecord[] = [];
  const written: string[] = [];
  try {
    for (const img of cleaned) {
      const id = uuidv7(now.getTime());
      const key = `verification/${userId}/${id}.jpg`;
      await c.storage.put(key, img.bytes, img.mime);
      written.push(key);
      docs.push({ id, submissionId, kind: "student_card", storageKey: key, mime: img.mime, size: img.bytes.length, sha256: img.sha256, purgeAfter: null, createdAt: now });
    }
    const sub: SubmissionRecord = { id: submissionId, userId, status: "pending", reviewerId: null, decisionReason: null, submittedAt: now, reviewedAt: null };
    await c.store.createSubmission(sub, docs);
  } catch (e) {
    // هیچ فایل یتیمی نماند
    await Promise.allSettled(written.map((k) => c.storage.delete(k)));
    if (e instanceof PendingExistsError) return { ok: false, code: "ALREADY_PENDING" };
    throw e;
  }
  await c.store.setProfileVerification(userId, "pending", null);
  return { ok: true, submissionId };
}

export type Decision = "approve" | "reject" | "needs_correction";
export type DecideResult = { ok: true } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "ALREADY_DECIDED" | "REASON_REQUIRED" };

const isReviewer = (u: UserRecord): boolean => u.status === "active" && (u.role === "moderator" || u.role === "admin");

export async function decideVerification(c: Container, reviewer: UserRecord, submissionId: string, decision: Decision, reason?: string): Promise<DecideResult> {
  if (!isReviewer(reviewer)) return { ok: false, code: "FORBIDDEN" };
  if (!isUuid(submissionId)) return { ok: false, code: "NOT_FOUND" };
  const cleanReason = reason?.trim().slice(0, 300) || null;
  if (decision !== "approve" && !cleanReason) return { ok: false, code: "REASON_REQUIRED" };

  const sub = await c.store.getSubmission(submissionId);
  if (!sub) return { ok: false, code: "NOT_FOUND" };
  const now = c.now();
  const status = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "needs_correction";
  const updated = await c.store.decideSubmission(submissionId, { status, reviewerId: reviewer.id, reason: cleanReason, reviewedAt: now });
  if (!updated) return { ok: false, code: "ALREADY_DECIDED" };

  await c.store.setProfileVerification(sub.userId, status, status === "approved" ? now : null);
  // مدارک پس از تصمیم برای مدت محدود نگه‌داری و سپس حذف می‌شوند (حداقل‌سازی داده)
  await c.store.setDocumentsPurgeAfter(submissionId, new Date(now.getTime() + VERIFICATION_POLICY.retainDaysAfterDecision * DAY));
  await c.store.appendAudit({
    id: uuidv7(now.getTime()),
    actorId: reviewer.id,
    action: `verification.${decision}`,
    targetType: "verification_submission",
    targetId: submissionId,
    before: { status: "pending" },
    after: { status },
    reason: cleanReason,
    createdAt: now,
  });
  await notify(c, sub.userId, decision === "approve" ? "verification_approved" : decision === "reject" ? "verification_rejected" : "verification_needs_correction");
  return { ok: true };
}

export type DocUrlResult = { ok: true; url: string } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" };

/** URL امضاشده‌ی کوتاه‌عمر برای ناظر. هر صدور در لاگ ممیزی ثبت می‌شود (T11). غیرمجاز ⇒ NOT_FOUND-مانند. */
export async function getDocumentUrlForReviewer(c: Container, reviewer: UserRecord, documentId: string): Promise<DocUrlResult> {
  if (!isReviewer(reviewer)) return { ok: false, code: "FORBIDDEN" };
  if (!isUuid(documentId)) return { ok: false, code: "NOT_FOUND" };
  const doc = await c.store.getDocument(documentId);
  if (!doc) return { ok: false, code: "NOT_FOUND" };
  const now = c.now();
  await c.store.appendAudit({
    id: uuidv7(now.getTime()),
    actorId: reviewer.id,
    action: "verification.document.view",
    targetType: "verification_document",
    targetId: doc.id,
    createdAt: now,
  });
  return { ok: true, url: await c.storage.getSignedUrl(doc.storageKey, VERIFICATION_POLICY.signedUrlTtlSec) };
}
