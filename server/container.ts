import { getEnv } from "../lib/env";
import { createLogger } from "../lib/log";
import type { Container } from "./auth/context";
import { loadSecrets } from "./crypto";
import { MemoryRateLimiter, UpstashRateLimiter, type RateLimiter } from "./rate-limit";
import { createSmsProvider } from "./sms";
import { createStorage } from "./storage";

let override: Container | undefined;
let cached: Promise<Container> | undefined;

/** فقط برای تست */
export function setContainerForTests(c: Container | undefined): void {
  override = c;
  cached = undefined; 
}

/** وابستگی‌ها یک‌بار ساخته می‌شوند. کلاینت دیتابیس به‌صورت lazy بارگذاری می‌شود. */
export function getContainer(): Promise<Container> {
  if (override) return Promise.resolve(override);
  cached ??= build();
  return cached;
}

async function build(): Promise<Container> {
  const env = getEnv();
  const { getDb } = await import("./db/client");
  const { DrizzleStore } = await import("./db/store");
  const limiter: RateLimiter =
    env.redisRestUrl && env.redisRestToken ? new UpstashRateLimiter(env.redisRestUrl, env.redisRestToken) : new MemoryRateLimiter();
  const memoryLimiterAllowed = env.appEnv === "local" || env.appEnv === "test" || (env.appEnv === "preview" && env.mockSmsEnabled);
if (!(env.redisRestUrl && env.redisRestToken) && !memoryLimiterAllowed) {
    throw new Error("محدودساز نرخ مبتنی بر Redis در این محیط لازم است");
  }
  return {
    env,
    store: new DrizzleStore(getDb()),
    limiter,
    sms: createSmsProvider(env),
    storage: createStorage(env),
    secrets: loadSecrets(env),
    now: () => new Date(),
    log: createLogger({ level: env.appEnv === "production" ? "info" : "debug" }),
  };
}
