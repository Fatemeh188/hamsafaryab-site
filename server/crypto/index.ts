import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { Env } from "../../lib/env";

export const sha256Hex = (data: string | Buffer): string => createHash("sha256").update(data).digest("hex");

export const hmacHex = (key: string | Buffer, data: string): string => createHmac("sha256", key).update(data).digest("hex");

/** مقایسه‌ی زمان‌ثابت دو رشته‌ی hex هم‌طول؛ ورودی نامعتبر → false */
export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0 || a.length % 2 !== 0) return false;
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** توکن تصادفی ۲۵۶ بیتی (base64url) برای نشست */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString("base64url");

/** کد OTP ۶ رقمی با منبع تصادفی امن (یکنواخت؛ بدون bias) */
export const generateOtpCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** کلید مشتق‌شده برای هر کاربرد (جداسازی دامنه‌ها) */
export const deriveKey = (master: string | Buffer, label: string): Buffer =>
  createHmac("sha256", master).update(`hamsafaryab:${label}`).digest();

/** رمزنگاری ستونی AES-256-GCM؛ قالب: v1:iv:tag:ciphertext (base64url) */
export function encryptField(plain: string, key: Buffer): string {
  if (key.length !== 32) throw new RangeError("کلید باید ۳۲ بایت باشد");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ct.toString("base64url")].join(":");
}

export function decryptField(token: string, key: Buffer): string {
  const [v, iv, tag, ct] = token.split(":");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("قالب داده‌ی رمزشده نامعتبر است");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

export interface Secrets {
  /** HMAC کد OTP */
  otpKey: Buffer;
  /** HMAC برای IP/User-Agent (ذخیره‌ی هش، نه مقدار خام) */
  fingerprintKey: Buffer;
  /** شاخص قابل‌جستجوی شماره موبایل */
  phoneIndexKey: Buffer;
  /** شاخص یکتایی شماره دانشجویی */
  studentNumberIndexKey: Buffer;
  /** رمزنگاری ستونی (AES-256-GCM) */
  fieldKey: Buffer;
}

// فقط local/test. هرگز در preview/production استفاده نمی‌شود.
const DEV_MASTER = Buffer.alloc(32, 7);

export function loadSecrets(env: Pick<Env, "appEnv" | "otpPepper" | "sessionPepper" | "fieldEncryptionKey">): Secrets {
  const dev = env.appEnv === "local" || env.appEnv === "test";
  const otp = env.otpPepper ?? (dev ? "dev-otp-pepper-not-for-production-000000" : undefined);
  const sess = env.sessionPepper ?? (dev ? "dev-session-pepper-not-for-production-0" : undefined);
  const fieldKey = env.fieldEncryptionKey ? Buffer.from(env.fieldEncryptionKey, "base64") : dev ? DEV_MASTER : undefined;
  if (!otp || !sess || !fieldKey) throw new Error("رازهای OTP_PEPPER / SESSION_PEPPER / FIELD_ENCRYPTION_KEY تنظیم نشده‌اند");
  if (fieldKey.length !== 32) throw new Error("FIELD_ENCRYPTION_KEY باید base64 یک کلید ۳۲ بایتی باشد");
  return {
    otpKey: deriveKey(otp, "otp"),
    fingerprintKey: deriveKey(sess, "fingerprint"),
    phoneIndexKey: deriveKey(fieldKey, "phone-index"),
    studentNumberIndexKey: deriveKey(fieldKey, "student-number-index"),
    fieldKey,
  };
}
