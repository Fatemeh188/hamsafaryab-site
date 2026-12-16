import type { Env } from "../../lib/env";
import type { Logger } from "../../lib/log";
import type { Secrets } from "../crypto";
import type { RateLimiter } from "../rate-limit";
import type { SmsProvider } from "../sms";
import type { StorageProvider } from "../storage";
import type { Store } from "./ports";

/** مجموعه‌ی وابستگی‌های سرور (تزریق‌پذیر برای تست) */
export interface Container {
  env: Env;
  store: Store;
  limiter: RateLimiter;
  sms: SmsProvider;
  storage: StorageProvider;
  secrets: Secrets;
  now: () => Date;
  log: Logger;
}
