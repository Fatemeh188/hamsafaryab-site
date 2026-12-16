import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { decryptField, deriveKey, encryptField, generateOtpCode, hmacHex, loadSecrets, randomToken, safeEqualHex, sha256Hex } from "../../server/crypto";
import { presignUrl, awsUriEncode } from "../../server/storage/sigv4";
import { MemoryStorage, S3Storage, assertSafeKey } from "../../server/storage";
import { MemoryRateLimiter, UpstashRateLimiter } from "../../server/rate-limit";
import { KavenegarSmsProvider, MockSmsProvider, SmsError, createSmsProvider } from "../../server/sms";
import { validateEnv } from "../../lib/env";
import { detectImageType, sanitizeImage, ImageError, MAX_UPLOAD_BYTES } from "../../server/images/sanitize";
import {
  isUuid, normalizePersianText, safeNextPath, validateDisplayName, validateFieldOfStudy, validateOtpCode, validateStudentNumber,
} from "../../lib/validation";

// ---------------- crypto ----------------
test("crypto: رمزنگاری AES-GCM رفت‌وبرگشت، دستکاری و کلید اشتباه", () => {
  const key = randomBytes(32);
  const enc = encryptField("+989123456789", key);
  assert.match(enc, /^v1:/);
  assert.equal(enc.includes("9123456789"), false);
  assert.equal(decryptField(enc, key), "+989123456789");
  assert.notEqual(encryptField("x", key), encryptField("x", key)); // IV تصادفی
  const parts = enc.split(":");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => decryptField(parts.join(":"), key));
  assert.throws(() => decryptField(enc, randomBytes(32)));
  assert.throws(() => encryptField("x", Buffer.alloc(16)));
});

test("crypto: HMAC، مقایسه‌ی زمان‌ثابت و کلیدهای مشتق", () => {
  const a = hmacHex("k", "msg");
  assert.equal(a.length, 64);
  assert.equal(safeEqualHex(a, hmacHex("k", "msg")), true);
  assert.equal(safeEqualHex(a, hmacHex("k2", "msg")), false);
  assert.equal(safeEqualHex(a, a.slice(2)), false);
  assert.equal(safeEqualHex("zz", "zz"), false);
  assert.equal(safeEqualHex("", ""), false);
  assert.notDeepEqual(deriveKey("m", "otp"), deriveKey("m", "phone"));
  assert.equal(sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("crypto: OTP ۶ رقمی (با صفر ابتدایی) و توکن ۲۵۶ بیتی", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const c = generateOtpCode();
    assert.match(c, /^\d{6}$/);
    seen.add(c);
  }
  assert.ok(seen.size > 1900);
  const t = randomToken();
  assert.equal(Buffer.from(t, "base64url").length, 32);
  assert.notEqual(t, randomToken());
});

test("crypto: loadSecrets فقط در local/test مقدار dev می‌دهد", () => {
  const dev = loadSecrets({ appEnv: "local", otpPepper: undefined, sessionPepper: undefined, fieldEncryptionKey: undefined });
  assert.equal(dev.fieldKey.length, 32);
  assert.throws(() => loadSecrets({ appEnv: "production", otpPepper: undefined, sessionPepper: undefined, fieldEncryptionKey: undefined }));
  assert.throws(() => loadSecrets({ appEnv: "preview", otpPepper: "x".repeat(40), sessionPepper: "y".repeat(40), fieldEncryptionKey: undefined }));
  assert.throws(() => loadSecrets({ appEnv: "test", otpPepper: "x", sessionPepper: "y", fieldEncryptionKey: Buffer.alloc(8).toString("base64") }));
});

// ---------------- SigV4 (بردار آزمون رسمی AWS) ----------------
test("SigV4: بردار رسمی مستندات AWS (presigned GET) دقیقاً بازتولید می‌شود", () => {
  const url = presignUrl({
    method: "GET",
    host: "examplebucket.s3.amazonaws.com",
    path: "/test.txt",
    region: "us-east-1",
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    expiresSec: 86400,
    now: new Date("2013-05-24T00:00:00Z"),
  });
  assert.ok(url.endsWith("X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404"), url);
  assert.ok(url.startsWith("https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request"));
});

test("SigV4: encode مسیر و S3Storage (put/get/delete) با fetch جعلی", async () => {
  assert.equal(awsUriEncode("a b/ج", false), "a%20b/%D8%AC");
  const calls: Array<{ url: string; method: string; ct?: string }> = [];
  const s3 = new S3Storage(
    { endpoint: "https://acct.r2.example", region: "auto", bucket: "priv", accessKeyId: "id", secretAccessKey: "sec" },
    async (url, init) => { calls.push({ url, method: init.method, ct: init.headers?.["Content-Type"] }); return { ok: true, status: 200 }; },
    () => new Date("2026-01-01T00:00:00Z"),
  );
  await s3.put("verification/u1/a.jpg", Buffer.from("x"), "image/jpeg");
  await s3.delete("verification/u1/a.jpg");
  const signed = await s3.getSignedUrl("verification/u1/a.jpg", 60);
  assert.equal(calls[0]?.method, "PUT");
  assert.equal(calls[0]?.ct, "image/jpeg");
  assert.ok(calls[0]?.url.startsWith("https://acct.r2.example/priv/verification/u1/a.jpg?X-Amz-"));
  assert.equal(calls[1]?.method, "DELETE");
  assert.match(signed, /X-Amz-Expires=60&/);
  const long = await s3.getSignedUrl("verification/u1/a.jpg", 99999);
  assert.match(long, /X-Amz-Expires=300&/); // سقف ۵ دقیقه
  const bad = new S3Storage({ endpoint: "https://e.example", region: "r", bucket: "b", accessKeyId: "i", secretAccessKey: "s" }, async () => ({ ok: false, status: 403 }));
  await assert.rejects(() => bad.put("a/b.jpg", Buffer.from("x"), "image/jpeg"));
});

test("storage: کلید ناامن رد می‌شود (path traversal)", async () => {
  for (const k of ["../etc/passwd", "a/../b", "/abs", "a//b", "a b", "", "a\\b", "x".repeat(300)]) assert.throws(() => assertSafeKey(k), Error, k);
  assertSafeKey("verification/0192/abc-1.jpg");
  const m = new MemoryStorage();
  await assert.rejects(() => m.put("../x", Buffer.from("1"), "image/jpeg"));
});

// ---------------- rate limit ----------------
test("MemoryRateLimiter: پنجره‌ی ثابت و بازنشانی", async () => {
  let t = 1_000_000;
  const rl = new MemoryRateLimiter(() => t);
  for (let i = 0; i < 3; i++) assert.equal((await rl.hit("k", 3, 60)).allowed, true);
  const blocked = await rl.hit("k", 3, 60);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1 && blocked.retryAfterSec <= 60);
  assert.equal((await rl.hit("other", 3, 60)).allowed, true);
  t += 61_000;
  assert.equal((await rl.hit("k", 3, 60)).allowed, true);
});

test("UpstashRateLimiter: شکل درخواست، تصمیم و fail-closed", async () => {
  let body = "";
  const ok = new UpstashRateLimiter("https://r.example/", "tok", async (url, init) => {
    body = init.body;
    assert.equal(url, "https://r.example/pipeline");
    assert.equal(init.headers.Authorization, "Bearer tok");
    return { ok: true, json: async () => [{ result: 2 }, { result: 1 }, { result: 55 }] };
  });
  const r = await ok.hit("otp:phone:abc", 5, 3600);
  assert.deepEqual(JSON.parse(body), [["INCR", "hs:rl:otp:phone:abc"], ["EXPIRE", "hs:rl:otp:phone:abc", "3600", "NX"], ["TTL", "hs:rl:otp:phone:abc"]]);
  assert.deepEqual(r, { allowed: true, remaining: 3, retryAfterSec: 55 });
  const over = new UpstashRateLimiter("https://r.example", "t", async () => ({ ok: true, json: async () => [{ result: 6 }, { result: 0 }, { result: 10 }] }));
  assert.equal((await over.hit("k", 5, 60)).allowed, false);
  const down = new UpstashRateLimiter("https://r.example", "t", async () => { throw new Error("net"); });
  assert.equal((await down.hit("k", 5, 60)).allowed, false);
  const bad = new UpstashRateLimiter("https://r.example", "t", async () => ({ ok: false, json: async () => ({}) }));
  assert.equal((await bad.hit("k", 5, 60)).allowed, false);
});

// ---------------- SMS ----------------
test("SMS: mock، خطا، کاوه‌نگار و factory", async () => {
  const m = new MockSmsProvider();
  await m.sendOtp("+989123456789", "123456");
  assert.deepEqual(m.outbox[0], { phone: "+989123456789", code: "123456" });
  m.failNext = true;
  await assert.rejects(() => m.sendOtp("+989123456789", "1"), SmsError);

  let url = "";
  const k = new KavenegarSmsProvider("KEY", "otp-tpl", async (u) => { url = u; return { ok: true, json: async () => ({ return: { status: 200 } }) }; });
  await k.sendOtp("+989123456789", "654321");
  assert.equal(url, "https://api.kavenegar.com/v1/KEY/verify/lookup.json?receptor=09123456789&token=654321&template=otp-tpl");
  const kBad = new KavenegarSmsProvider("KEY", "t", async () => ({ ok: true, json: async () => ({ return: { status: 411 } }) }));
  await assert.rejects(() => kBad.sendOtp("+989123456789", "1"), (e: unknown) => e instanceof SmsError && !String(e.message).includes("989"));
  const kNet = new KavenegarSmsProvider("KEY", "t", async () => { throw new Error("boom 09123456789"); });
  await assert.rejects(() => kNet.sendOtp("+989123456789", "1"), (e: unknown) => e instanceof SmsError && !String(e.message).includes("0912"));

  const local = validateEnv({ APP_ENV: "local", APP_URL: "http://localhost:3000", SMS_PROVIDER: "mock" });
  assert.ok(createSmsProvider(local) instanceof MockSmsProvider);
  const prodLike = { ...local, appEnv: "production" as const, mockSmsEnabled: false };
  assert.throws(() => createSmsProvider(prodLike));
});

// ---------------- validation ----------------
test("validation: نام نمایشی", () => {
  assert.deepEqual(validateDisplayName("  علی   رضایی "), { ok: true, value: "علی رضایی" });
  assert.deepEqual(validateDisplayName("مهدیه‌السادات"), { ok: true, value: "مهدیه‌السادات" });
  assert.deepEqual(validateDisplayName("عليرضا"), { ok: true, value: "علیرضا" }); // ي → ی
  assert.deepEqual(validateDisplayName("Sara K"), { ok: true, value: "Sara K" });
  for (const bad of ["", "ع", "x".repeat(41), "علی ۱۲۳", "09123456789", "http://x.ir", "<script>", 5, null, undefined]) {
    assert.equal(validateDisplayName(bad as unknown).ok, false, String(bad));
  }
});

test("validation: شماره دانشجویی، رشته، کد OTP", () => {
  assert.deepEqual(validateStudentNumber("۹۸۱۲۳۴۵۶۷"), { ok: true, value: "981234567" });
  assert.deepEqual(validateStudentNumber(" 9812 34567 "), { ok: true, value: "981234567" });
  for (const bad of ["12345", "1".repeat(15), "98a12345", "", "-981234567", 981234567]) assert.equal(validateStudentNumber(bad as unknown).ok, false, String(bad));
  assert.deepEqual(validateFieldOfStudy("مهندسی کامپیوتر"), { ok: true, value: "مهندسی کامپیوتر" });
  assert.deepEqual(validateFieldOfStudy("علوم (پایه) - ریاضی"), { ok: true, value: "علوم (پایه) - ریاضی" });
  assert.equal(validateFieldOfStudy("a;drop table").ok, false);
  assert.deepEqual(validateOtpCode("۱۲۳۴۵۶"), { ok: true, value: "123456" });
  for (const bad of ["12345", "1234567", "12a456", "", 123456]) assert.equal(validateOtpCode(bad as unknown).ok, false);
  assert.equal(normalizePersianText("كتاب  ي"), "کتاب ی");
});

test("validation: safeNextPath مانع open redirect (T12)", () => {
  assert.equal(safeNextPath("/dashboard"), "/dashboard");
  assert.equal(safeNextPath("/rides/new?x=1"), "/rides/new?x=1");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com", "", "/api/me", "/_next/x", "/a\u0000b", "/" + "a".repeat(250), undefined, 5, "/%2F%2Fevil.com/../..//x"]) {
    const r = safeNextPath(bad as unknown);
    assert.ok(r === "/" || r.startsWith("/%2F"), String(bad) + " → " + r);
    if (typeof bad === "string" && bad.startsWith("/%2F")) assert.equal(new URL(r, "http://h.test").origin, "http://h.test");
  }
  assert.equal(safeNextPath("//evil.com", "/home"), "/home");
  assert.equal(isUuid("0192f0a0-7b1c-7000-8000-000000000001"), true);
  assert.equal(isUuid("not-a-uuid"), false);
});

// ---------------- image sanitize (نیازمند sharp) ----------------
async function sharpOrNull() {
  try { return (await import("sharp")).default; } catch { return null; }
}

test("images: magic bytes", () => {
  assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
  assert.equal(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), "png");
  assert.equal(detectImageType(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")), "webp");
  assert.equal(detectImageType(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(detectImageType(Buffer.from("GIF89a")), null);
  assert.equal(detectImageType(Buffer.from("MZ\x90\x00")), null);
});

test("images: sanitize — بازرمزگذاری، حذف EXIF/GPS، کاهش ابعاد، رد محتوای مخرب", async (t) => {
  const sharp = await sharpOrNull();
  if (!sharp) return t.skip("sharp نصب نیست");
  const big = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#336699" } })
    .withExif({ IFD0: { Copyright: "SECRET-OWNER", ImageDescription: "gps-home" } })
    .jpeg().toBuffer();
  assert.ok(big.includes(Buffer.from("SECRET-OWNER")), "پیش‌شرط: EXIF در ورودی هست");
  const out = await sanitizeImage(big);
  assert.equal(out.mime, "image/jpeg");
  assert.ok(out.width <= 1600 && out.height <= 1600);
  assert.equal(out.bytes.includes(Buffer.from("SECRET-OWNER")), false);
  assert.equal(out.bytes.includes(Buffer.from("gps-home")), false);
  assert.equal(detectImageType(out.bytes), "jpeg");
  assert.match(out.sha256, /^[0-9a-f]{64}$/);
  // PNG هم پذیرفته و به JPEG تبدیل می‌شود
  const png = await sharp({ create: { width: 50, height: 50, channels: 4, background: "#fff" } }).png().toBuffer();
  assert.equal(detectImageType((await sanitizeImage(png)).bytes), "jpeg");
  // رد: خالی، بزرگ، غیرتصویر، تصویر خراب با هدر درست، پلی‌گلات
  await assert.rejects(() => sanitizeImage(Buffer.alloc(0)), (e: unknown) => e instanceof ImageError && e.code === "EMPTY");
  await assert.rejects(() => sanitizeImage(Buffer.alloc(MAX_UPLOAD_BYTES + 1, 0xff)), (e: unknown) => e instanceof ImageError && e.code === "TOO_LARGE");
  await assert.rejects(() => sanitizeImage(Buffer.from("<?php system($_GET['c']); ?>")), (e: unknown) => e instanceof ImageError && e.code === "UNSUPPORTED");
  await assert.rejects(() => sanitizeImage(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("garbage-not-a-jpeg")])), (e: unknown) => e instanceof ImageError && e.code === "CORRUPT");
  const poly = Buffer.concat([png, Buffer.from("<script>alert(1)</script>")]);
  const cleaned = await sanitizeImage(poly);
  assert.equal(cleaned.bytes.includes(Buffer.from("<script>")), false);
});
