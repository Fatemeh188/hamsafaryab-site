import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { validateEnv, EnvError, isDevOtpPanelAllowed } from "../../lib/env";
import { createLogger, redact, REDACTED } from "../../lib/log";
import { uuidv7 } from "../../server/lib/uuid7";

const require = createRequire(import.meta.url);
const sw = require("../../public/sw.js") as {
  shouldCache: (url: string, method: string, origin: string) => boolean;
  cacheName: (v: string) => string;
};

const strong = () => randomBytes(24).toString("base64"); // 32 نویسه
const key32 = () => randomBytes(32).toString("base64");

const prodBase = () => ({
  APP_ENV: "production",
  VERCEL_ENV: "production",
  APP_URL: "https://hamsafaryab.example",
  DATABASE_URL: "postgres://u:p@h/db",
  SMS_PROVIDER: "kavenegar",
  SESSION_PEPPER: strong(),
  OTP_PEPPER: strong(),
  FIELD_ENCRYPTION_KEY: key32(),
  CRON_SECRET: strong(),
  REDIS_REST_URL: "https://redis.example",
  REDIS_REST_TOKEN: "tok",
  SMS_API_KEY: "k",
  STORAGE_PROVIDER: "s3",
  STORAGE_ENDPOINT: "https://s3.example",
  STORAGE_ACCESS_KEY_ID: "id",
  STORAGE_SECRET_ACCESS_KEY: "sec",
  STORAGE_BUCKET_PRIVATE: "b",
});

// ---------- env ----------
test("env: local با mock معتبر است و پنل OTP مجاز", () => {
  const e = validateEnv({ APP_ENV: "local", APP_URL: "http://localhost:3000", SMS_PROVIDER: "mock" });
  assert.equal(e.mockSmsEnabled, true);
  assert.equal(isDevOtpPanelAllowed(e), true);
});

test("env: production با mock رد می‌شود (T2)", () => {
  assert.throws(() => validateEnv({ ...prodBase(), SMS_PROVIDER: "mock" }), (err: unknown) => {
    assert.ok(err instanceof EnvError);
    assert.ok(err.problems.some((p) => p.includes("SMS_PROVIDER=mock")));
    return true;
  });
});

test("env: production بدون SMS_PROVIDER → پیش‌فرض mock است و رد می‌شود", () => {
  const { SMS_PROVIDER: _omit, ...rest } = prodBase();
  assert.throws(() => validateEnv(rest), EnvError);
});

test("env: production معتبر؛ پنل OTP هرگز مجاز نیست", () => {
  const e = validateEnv(prodBase());
  assert.equal(e.mockSmsEnabled, false);
  assert.equal(isDevOtpPanelAllowed(e), false);
});

test("env: preview فقط با ALLOW_MOCK_SMS_IN_PREVIEW=true ماک می‌گیرد (T20)", () => {
  const base = { APP_ENV: "preview", VERCEL_ENV: "preview", APP_URL: "https://pr-1.example", SMS_PROVIDER: "mock" };
  assert.throws(() => validateEnv(base), EnvError);
  assert.equal(validateEnv({ ...base, ALLOW_MOCK_SMS_IN_PREVIEW: "true" }).mockSmsEnabled, true);
});

test("env: ناهماهنگی VERCEL_ENV و APP_ENV", () => {
  assert.throws(
    () => validateEnv({ ...prodBase(), APP_ENV: "local", SMS_PROVIDER: "mock", VERCEL_ENV: "production" }),
    EnvError,
  );
  assert.throws(() => validateEnv({ ...prodBase(), VERCEL_ENV: "preview" }), EnvError);
});

test("env: رازهای ضعیف/جایگزین در production رد می‌شوند", () => {
  assert.throws(() => validateEnv({ ...prodBase(), SESSION_PEPPER: "change-me" }), EnvError);
  assert.throws(() => validateEnv({ ...prodBase(), OTP_PEPPER: "short" }), EnvError);
  assert.throws(() => validateEnv({ ...prodBase(), FIELD_ENCRYPTION_KEY: "abc" }), EnvError);
  const same = strong();
  assert.throws(() => validateEnv({ ...prodBase(), SESSION_PEPPER: same, OTP_PEPPER: same }), EnvError);
});

test("env: http در production رد می‌شود و APP_ENV اجباری است", () => {
  assert.throws(() => validateEnv({ ...prodBase(), APP_URL: "http://x.example" }), EnvError);
  assert.throws(() => validateEnv({ APP_URL: "http://localhost" }), EnvError);
  assert.throws(() => validateEnv({ APP_ENV: "staging", APP_URL: "http://localhost" }), EnvError);
});

test("env: پیام خطا مقدار رازها را فاش نمی‌کند", () => {
  const secret = "my-super-secret-value-that-should-not-leak-1234567890";
  try {
    validateEnv({ ...prodBase(), SMS_PROVIDER: "mock", SESSION_PEPPER: secret + "x", OTP_PEPPER: secret + "x" });
    assert.fail("باید خطا می‌داد");
  } catch (e) {
    assert.ok(e instanceof EnvError);
    assert.equal(e.message.includes(secret), false);
  }
});

// ---------- log ----------
test("log: کلیدهای حساس و الگوها ردکت می‌شوند (T16)", () => {
  const lines: string[] = [];
  const log = createLogger({ sink: (l) => lines.push(l), level: "debug" });
  log.info("ورود برای 09123456789", {
    phone: "+989123456789",
    otp: "123456",
    nested: { token: "abc", note: "تماس 09351234567", ok: 1 },
    header: "Bearer abc.def.ghi",
    plate: "12ب345-67",
  });
  assert.equal(lines.length, 1);
  const out = lines[0] as string;
  assert.equal(out.includes("9123456789"), false);
  assert.equal(out.includes("9351234567"), false);
  assert.equal(out.includes("123456"), false);
  assert.equal(out.includes("abc.def.ghi"), false);
  assert.equal(out.includes("12ب345"), false);
  const parsed = JSON.parse(out);
  assert.equal(parsed.phone, REDACTED);
  assert.equal(parsed.nested.ok, 1);
});

test("log: سطح و child", () => {
  const lines: string[] = [];
  const log = createLogger({ sink: (l) => lines.push(l), level: "warn" }).child({ requestId: "r1" });
  log.info("نادیده");
  log.error("خطا", { err: new Error("اتصال 09123456789") });
  assert.equal(lines.length, 1);
  const p = JSON.parse(lines[0] as string);
  assert.equal(p.requestId, "r1");
  assert.equal(JSON.stringify(p).includes("9123456789"), false);
});

test("redact: ساختارهای چرخه‌ای عمیق بی‌خطر", () => {
  const a: Record<string, unknown> = { x: 1 };
  a.self = a;
  assert.doesNotThrow(() => redact(a));
});

// ---------- uuid ----------
test("uuidv7: قالب، نسخه و ترتیب زمانی", () => {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const a = uuidv7(1_700_000_000_000);
  const b = uuidv7(1_700_000_000_001);
  assert.match(a, re);
  assert.match(b, re);
  assert.ok(a.slice(0, 13) < b.slice(0, 13));
  assert.notEqual(uuidv7(5), uuidv7(5));
  assert.equal(a.slice(0, 8) + a.slice(9, 13), (1_700_000_000_000).toString(16).padStart(12, "0"));
});

// ---------- service worker policy ----------
test("sw: فقط پوسته‌ی ایستا کش‌پذیر است (T18)", () => {
  const o = "https://app.example";
  assert.equal(sw.shouldCache("/_next/static/chunks/a.js", "GET", o), true);
  assert.equal(sw.shouldCache("/_next/static/css/a.css?v=1", "GET", o), true);
  assert.equal(sw.shouldCache("/icons/icon-192.png", "GET", o), true);
  assert.equal(sw.shouldCache("/fonts/vazirmatn.woff2", "GET", o), true);
});

test("sw: API، صفحات، پیام‌ها و غیر GET هرگز کش نمی‌شوند", () => {
  const o = "https://app.example";
  for (const p of ["/api/me", "/api/auth/otp/request", "/api/conversations/1/messages", "/dashboard", "/messages", "/profile", "/", "/admin", "/uploads/doc.png", "/icons/x.png?token=1"]) {
    assert.equal(sw.shouldCache(p, "GET", o), false, p);
  }
  assert.equal(sw.shouldCache("/_next/static/a.js", "POST", o), false);
  assert.equal(sw.shouldCache("https://evil.example/_next/static/a.js", "GET", o), false);
  assert.equal(sw.shouldCache("//evil.example/icons/a.png", "GET", o), false);
});

test("sw: نام کش نسخه‌دار است", () => {
  assert.equal(sw.cacheName("abc123"), "hs-static-abc123");
});

test("env: production بدون Redis/Storage یا با ذخیره‌ساز local رد می‌شود", () => {
  const { REDIS_REST_URL: _r, ...noRedis } = prodBase();
  assert.throws(() => validateEnv(noRedis), EnvError);
  assert.throws(() => validateEnv({ ...prodBase(), STORAGE_PROVIDER: "local" }), EnvError);
  const { STORAGE_BUCKET_PRIVATE: _b, ...noBucket } = prodBase();
  assert.throws(() => validateEnv(noBucket), EnvError);
  assert.throws(() => validateEnv({ ...prodBase(), SMS_API_KEY: "" }), EnvError);
  assert.throws(() => validateEnv({ APP_ENV: "preview", APP_URL: "https://x.example", SMS_PROVIDER: "kavenegar", STORAGE_PROVIDER: "memory" }), EnvError);
});
