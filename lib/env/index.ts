/**
 * اعتبارسنجی متغیرهای محیطی در راه‌اندازی سرور (بدون وابستگی).
 *
 * قاعده‌ی کلیدی (T2/T20): SMS ماک و نمایش OTP هرگز نباید در production فعال شود؛
 * این‌جا سمت سرور اجرا می‌شود و فقط پنهان‌کردن کامپوننت نیست.
 * پیام‌های خطا فقط نام متغیر را می‌گویند، هرگز مقدار را.
 */

import { MAP_KEY_RE } from "../map";

export const APP_ENVS = ["local", "test", "preview", "production"] as const;
export type AppEnv = (typeof APP_ENVS)[number];

export interface Env {
  appEnv: AppEnv;
  appUrl: string;
  databaseUrl: string | undefined;
  smsProvider: string;
  /** فقط وقتی true که ماک مجاز و فعال است؛ در production هرگز true نمی‌شود */
  mockSmsEnabled: boolean;
  sessionPepper: string | undefined;
  otpPepper: string | undefined;
  fieldEncryptionKey: string | undefined;
  cronSecret: string | undefined;
  smsApiKey: string | undefined;
  smsTemplate: string | undefined;
  redisRestUrl: string | undefined;
  redisRestToken: string | undefined;
  /** «none» ⇒ همیشه طرح ساده‌ی مسیر؛ «neshan» + کلید وب معتبر ⇒ نقشه‌ی تعاملی (با کلیک کاربر) */
  mapProvider: "none" | "neshan" | "osm";
  /** فقط سمت سرور (geocode)؛ هرگز به کلاینت نمی‌رود */
  neshanServerKey: string | undefined;
  /** کلید وب نشان؛ ذاتاً عمومی (محدود به دامنه در پنل نشان) */
  neshanWebKey: string | undefined;
  storageProvider: "s3" | "local" | "memory";
  storage: {
    endpoint: string | undefined;
    region: string;
    bucketPrivate: string | undefined;
    accessKeyId: string | undefined;
    secretAccessKey: string | undefined;
  };
}

export class EnvError extends Error {
  readonly problems: readonly string[];
  constructor(problems: string[]) {
    super(`پیکربندی محیط نامعتبر است:\n- ${problems.join("\n- ")}`);
    this.name = "EnvError";
    this.problems = problems;
  }
}

type Source = Record<string, string | undefined>;

const PLACEHOLDERS = new Set(["", "change-me", "changeme", "replace-me", "secret", "password"]);

function weakSecret(v: string | undefined): boolean {
  return !v || PLACEHOLDERS.has(v.trim().toLowerCase()) || v.length < 32;
}

function isBase64Key32(v: string | undefined): boolean {
  if (!v) return false;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(v)) return false;
  return Buffer.from(v, "base64").length === 32;
}

export function validateEnv(source: Source): Env {
  const problems: string[] = [];

  const appEnvRaw = source.APP_ENV;
  if (!appEnvRaw || !(APP_ENVS as readonly string[]).includes(appEnvRaw)) {
    // بدون APP_ENV معتبر ادامه‌ی بررسی‌ها بی‌معنی است
    throw new EnvError([`APP_ENV باید یکی از ${APP_ENVS.join(" | ")} باشد`]);
  }
  const appEnv = appEnvRaw as AppEnv;

  // جلوگیری از اشتباه گرفتن محیط‌ها روی Vercel
  const vercelEnv = source.VERCEL_ENV;
  if (vercelEnv === "production" && appEnv !== "production") {
    problems.push("VERCEL_ENV=production اما APP_ENV=production نیست");
  }
  if (vercelEnv === "preview" && appEnv !== "preview") {
    problems.push("VERCEL_ENV=preview اما APP_ENV=preview نیست");
  }
  if (appEnv === "production" && vercelEnv && vercelEnv !== "production") {
    problems.push("APP_ENV=production روی استقرار غیر-production Vercel مجاز نیست");
  }

  const appUrl = source.APP_URL ?? "";
  if (!appUrl) problems.push("APP_URL تنظیم نشده است");
  else {
    try {
      const u = new URL(appUrl);
      if ((appEnv === "production" || appEnv === "preview") && u.protocol !== "https:") {
        problems.push("APP_URL در preview/production باید https باشد");
      }
    } catch {
      problems.push("APP_URL یک URL معتبر نیست");
    }
  }

  const smsProvider = (source.SMS_PROVIDER ?? "mock").trim();
  const mockAllowed =
    appEnv === "local" || appEnv === "test" || (appEnv === "preview" && source.ALLOW_MOCK_SMS_IN_PREVIEW === "true");
  if (smsProvider === "mock" && !mockAllowed) {
    problems.push("SMS_PROVIDER=mock در این محیط مجاز نیست (فقط local/test)");
  }

  if (appEnv === "production") {
    if (!source.DATABASE_URL) problems.push("DATABASE_URL تنظیم نشده است");
    if (weakSecret(source.SESSION_PEPPER)) problems.push("SESSION_PEPPER ضعیف یا تنظیم‌نشده است (حداقل ۳۲ نویسه تصادفی)");
    if (weakSecret(source.OTP_PEPPER)) problems.push("OTP_PEPPER ضعیف یا تنظیم‌نشده است (حداقل ۳۲ نویسه تصادفی)");
    if (!isBase64Key32(source.FIELD_ENCRYPTION_KEY)) problems.push("FIELD_ENCRYPTION_KEY باید base64 یک کلید ۳۲ بایتی باشد");
    if (weakSecret(source.CRON_SECRET)) problems.push("CRON_SECRET ضعیف یا تنظیم‌نشده است");
    if (!source.REDIS_REST_URL || !source.REDIS_REST_TOKEN) problems.push("REDIS_REST_URL و REDIS_REST_TOKEN برای محدودسازی نرخ لازم است");
    if (smsProvider !== "mock" && !source.SMS_API_KEY) problems.push("SMS_API_KEY برای ارائه‌دهنده‌ی پیامک تنظیم نشده است");
    if ((source.STORAGE_PROVIDER ?? "s3") !== "s3") problems.push("STORAGE_PROVIDER در production باید s3 باشد");
    for (const k of ["STORAGE_ENDPOINT", "STORAGE_ACCESS_KEY_ID", "STORAGE_SECRET_ACCESS_KEY", "STORAGE_BUCKET_PRIVATE"]) {
      if (!source[k]) problems.push(`${k} تنظیم نشده است`);
    }
    if (source.SESSION_PEPPER && source.SESSION_PEPPER === source.OTP_PEPPER) {
      problems.push("SESSION_PEPPER و OTP_PEPPER نباید یکسان باشند");
    }
  }

  const storageProviderRaw = source.STORAGE_PROVIDER ?? (appEnv === "local" || appEnv === "test" ? "local" : "s3");
  if (!["s3", "local", "memory"].includes(storageProviderRaw)) problems.push("STORAGE_PROVIDER باید s3 | local | memory باشد");
  if ((storageProviderRaw === "local" || storageProviderRaw === "memory") && !(appEnv === "local" || appEnv === "test")) {
    problems.push("ذخیره‌ساز local/memory فقط در local/test مجاز است");
  }

  const mapProviderRaw = (source.MAP_PROVIDER ?? "none").trim() || "none";
  if (mapProviderRaw !== "none" && mapProviderRaw !== "neshan" && mapProviderRaw !== "osm") problems.push("MAP_PROVIDER باید none | neshan | osm باشد");
  const nonEmpty = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
  const neshanServerKey = nonEmpty(source.NESHAN_SERVER_KEY);
  const neshanWebKey = nonEmpty(source.NESHAN_WEB_KEY);
  // مقدار کلید هرگز در پیام خطا نمی‌آید
  if (neshanServerKey && !MAP_KEY_RE.test(neshanServerKey)) problems.push("NESHAN_SERVER_KEY قالب معتبر ندارد");
  if (neshanWebKey && !MAP_KEY_RE.test(neshanWebKey)) problems.push("NESHAN_WEB_KEY قالب معتبر ندارد");

  if (problems.length > 0) throw new EnvError(problems);

  return {
    appEnv,
    appUrl,
    databaseUrl: source.DATABASE_URL,
    smsProvider,
    mockSmsEnabled: smsProvider === "mock" && mockAllowed,
    sessionPepper: source.SESSION_PEPPER,
    otpPepper: source.OTP_PEPPER,
    fieldEncryptionKey: source.FIELD_ENCRYPTION_KEY,
    cronSecret: source.CRON_SECRET,
    smsApiKey: source.SMS_API_KEY,
    smsTemplate: source.SMS_TEMPLATE,
    redisRestUrl: source.REDIS_REST_URL,
    redisRestToken: source.REDIS_REST_TOKEN,
    mapProvider: mapProviderRaw as "none" | "neshan" | "osm",
    neshanServerKey,
    neshanWebKey,
    storageProvider: storageProviderRaw as "s3" | "local" | "memory",
    storage: {
      endpoint: source.STORAGE_ENDPOINT,
      region: source.STORAGE_REGION ?? "auto",
      bucketPrivate: source.STORAGE_BUCKET_PRIVATE,
      accessKeyId: source.STORAGE_ACCESS_KEY_ID,
      secretAccessKey: source.STORAGE_SECRET_ACCESS_KEY,
    },
  };
}

let cached: Env | undefined;

/** نسخه‌ی memoize‌شده برای استفاده در سرور (فقط روی سرور import شود) */
export function getEnv(): Env {
  cached ??= validateEnv(process.env);
  return cached;
}

/** فقط برای تست */
export function __resetEnvCacheForTests(): void {
  cached = undefined;
}

/** آیا پنل OTP توسعه می‌تواند نمایش داده شود؟ (فقط ماک فعال و محیط غیر production) */
export function isDevOtpPanelAllowed(env: Env): boolean {
  return env.mockSmsEnabled && env.appEnv !== "production";
}
