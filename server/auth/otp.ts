import { hmacHex, generateOtpCode, safeEqualHex, encryptField, decryptField } from "../crypto";
import { normalizeIranMobile } from "../../lib/i18n/phone";
import { validateOtpCode } from "../../lib/validation";
import { uuidv7 } from "../lib/uuid7";
import type { Container } from "./context";
import type { UserRecord } from "./ports";
import { createSession, type CreatedSession } from "./session";
import { isDevOtpPanelAllowed } from "../../lib/env";

/** سیاست OTP (مدل تهدید T1) */
export const OTP_POLICY = {
  ttlSec: 120,
  maxAttempts: 5,
  cooldownSec: 60,
  requestsPerPhonePerHour: 5,
  requestsPerIpPerHour: 20,
  verifyPerPhonePerHour: 20,
  verifyPerIpPerHour: 40,
} as const;

export const phoneHashOf = (c: Pick<Container, "secrets">, e164: string): string => hmacHex(c.secrets.phoneIndexKey, e164);
export const clientHashOf = (c: Pick<Container, "secrets">, v: string): string => hmacHex(c.secrets.fingerprintKey, v);
const codeHmacOf = (c: Pick<Container, "secrets">, phoneHash: string, code: string): string => hmacHex(c.secrets.otpKey, `${phoneHash}:${code}`);

export type RequestOtpResult =
  | { status: "sent"; resendAfterSec: number; devCode?: string }
  | { status: "invalid_phone" }
  | { status: "rate_limited"; retryAfterSec: number }
  | { status: "sms_failed" };

export async function requestOtp(c: Container, input: { phone: unknown; ip: string }): Promise<RequestOtpResult> {
  const phone = typeof input.phone === "string" ? normalizeIranMobile(input.phone) : null;
  if (!phone) return { status: "invalid_phone" };

  const now = c.now();
  const ph = phoneHashOf(c, phone);
  const ipHash = clientHashOf(c, input.ip);

  // ۱) سقف IP (مهاجم را محدود می‌کند، نه قربانی را)
  const ipLimit = await c.limiter.hit(`otp:req:ip:${ipHash}`, OTP_POLICY.requestsPerIpPerHour, 3600);
  if (!ipLimit.allowed) return { status: "rate_limited", retryAfterSec: ipLimit.retryAfterSec };

  // ۲) cooldown — قبل از شمارش سهمیه‌ی شماره، تا درخواست‌های سریع سهمیه را نسوزانند
  const latest = await c.store.getLatestOtpChallenge(ph);
  if (latest) {
    const elapsed = (now.getTime() - latest.createdAt.getTime()) / 1000;
    if (elapsed < OTP_POLICY.cooldownSec) return { status: "rate_limited", retryAfterSec: Math.ceil(OTP_POLICY.cooldownSec - elapsed) };
  }

  // ۳) سقف ساعتی هر شماره
  const phoneLimit = await c.limiter.hit(`otp:req:phone:${ph}`, OTP_POLICY.requestsPerPhonePerHour, 3600);
  if (!phoneLimit.allowed) return { status: "rate_limited", retryAfterSec: phoneLimit.retryAfterSec };

  const code = generateOtpCode();
  await c.store.invalidateOtpChallenges(ph);
  await c.store.createOtpChallenge({
    id: uuidv7(now.getTime()),
    phoneHash: ph,
    codeHmac: codeHmacOf(c, ph, code),
    expiresAt: new Date(now.getTime() + OTP_POLICY.ttlSec * 1000),
    attempts: 0,
    consumedAt: null,
    ipHash,
    createdAt: now,
  });

  try {
    await c.sms.sendOtp(phone, code);
  } catch {
    c.log.error("otp.sms_failed", { ipHash });
    return { status: "sms_failed" };
  }

  const exposeDev = isDevOtpPanelAllowed(c.env);
  return { status: "sent", resendAfterSec: OTP_POLICY.cooldownSec, ...(exposeDev ? { devCode: code } : {}) };
}

export type VerifyOtpResult =
  | { status: "ok"; user: UserRecord; isNewUser: boolean; session: CreatedSession }
  | { status: "invalid" }
  | { status: "rate_limited"; retryAfterSec: number }
  | { status: "suspended" };

export async function verifyOtp(c: Container, input: { phone: unknown; code: unknown; ip: string; userAgent: string }): Promise<VerifyOtpResult> {
  const phone = typeof input.phone === "string" ? normalizeIranMobile(input.phone) : null;
  const code = validateOtpCode(input.code);
  if (!phone || !code.ok) return { status: "invalid" };

  const now = c.now();
  const ph = phoneHashOf(c, phone);
  const ipHash = clientHashOf(c, input.ip);

  const ipLimit = await c.limiter.hit(`otp:verify:ip:${ipHash}`, OTP_POLICY.verifyPerIpPerHour, 3600);
  const phoneLimit = await c.limiter.hit(`otp:verify:phone:${ph}`, OTP_POLICY.verifyPerPhonePerHour, 3600);
  if (!ipLimit.allowed || !phoneLimit.allowed) {
    return { status: "rate_limited", retryAfterSec: Math.max(ipLimit.allowed ? 0 : ipLimit.retryAfterSec, phoneLimit.allowed ? 0 : phoneLimit.retryAfterSec) };
  }

  const ch = await c.store.getLatestOtpChallenge(ph);
  if (!ch || ch.consumedAt || ch.expiresAt <= now || ch.attempts >= OTP_POLICY.maxAttempts) return { status: "invalid" };

  // تلاش قبل از مقایسه شمرده می‌شود (مقاوم در برابر درخواست‌های هم‌زمان)
  const attempts = await c.store.incrementOtpAttempts(ch.id);
  if (attempts > OTP_POLICY.maxAttempts) return { status: "invalid" };

  if (!safeEqualHex(ch.codeHmac, codeHmacOf(c, ph, code.value))) return { status: "invalid" };

  // مصرف اتمیک: دو درخواست هم‌زمان با کد درست، فقط یکی موفق می‌شود
  if (!(await c.store.consumeOtpChallenge(ch.id, now))) return { status: "invalid" };

  let user = await c.store.findUserByPhoneHash(ph);
  let isNewUser = false;
  if (!user) {
    user = await c.store.createUser({
      id: uuidv7(now.getTime()),
      phoneHash: ph,
      phoneEnc: encryptField(phone, c.secrets.fieldKey),
      role: "student",
      status: "active",
      displayName: null,
      suspendedUntil: null,
    });
    isNewUser = true;
  }
  if (user.status !== "active") return { status: "suspended" };

  const session = await createSession(c, { userId: user.id, userAgent: input.userAgent, ip: input.ip });
  return { status: "ok", user, isNewUser, session };
}

/**
 * تأیید هویت مجدد برای کارهای حساس (مثل حذف حساب): کد به شماره‌ی خودِ کاربر می‌رود.
 * همان سقف‌های requestOtp اعمال می‌شود.
 */
export async function requestOtpForUser(c: Container, user: UserRecord, ip: string): Promise<RequestOtpResult> {
  let phone: string;
  try {
    phone = decryptField(user.phoneEnc, c.secrets.fieldKey);
  } catch {
    return { status: "invalid_phone" };
  }
  return requestOtp(c, { phone, ip });
}

export type ConfirmOtpResult = { status: "ok" } | { status: "invalid" } | { status: "rate_limited"; retryAfterSec: number };

/**
 * بررسی کد برای کاربرِ واردشده، بدون ساخت نشست و بدون ساخت کاربر.
 * عمداً از verifyOtp جدا نوشته شده تا مسیر ورود دست‌نخورده بماند؛ سقف‌ها و مصرف اتمیک یکسان‌اند.
 */
export async function confirmOtpForUser(c: Container, user: UserRecord, input: { code: unknown; ip: string }): Promise<ConfirmOtpResult> {
  const code = validateOtpCode(input.code);
  if (!code.ok) return { status: "invalid" };
  const now = c.now();
  const ph = user.phoneHash;
  const ipHash = clientHashOf(c, input.ip);
  const ipLimit = await c.limiter.hit(`otp:verify:ip:${ipHash}`, OTP_POLICY.verifyPerIpPerHour, 3600);
  const phoneLimit = await c.limiter.hit(`otp:verify:phone:${ph}`, OTP_POLICY.verifyPerPhonePerHour, 3600);
  if (!ipLimit.allowed || !phoneLimit.allowed) {
    return { status: "rate_limited", retryAfterSec: Math.max(ipLimit.allowed ? 0 : ipLimit.retryAfterSec, phoneLimit.allowed ? 0 : phoneLimit.retryAfterSec) };
  }
  const ch = await c.store.getLatestOtpChallenge(ph);
  if (!ch || ch.consumedAt || ch.expiresAt <= now || ch.attempts >= OTP_POLICY.maxAttempts) return { status: "invalid" };
  const attempts = await c.store.incrementOtpAttempts(ch.id);
  if (attempts > OTP_POLICY.maxAttempts) return { status: "invalid" };
  if (!safeEqualHex(ch.codeHmac, codeHmacOf(c, ph, code.value))) return { status: "invalid" };
  if (!(await c.store.consumeOtpChallenge(ch.id, now))) return { status: "invalid" };
  return { status: "ok" };
}
