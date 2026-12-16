import { validateEnv, type Env } from "../../lib/env";
import { createLogger } from "../../lib/log";
import type { Container } from "../../server/auth/context";
import { loadSecrets } from "../../server/crypto";
import { MemoryStore } from "../../server/db/memory-store";
import { MemoryRateLimiter } from "../../server/rate-limit";
import { MockSmsProvider } from "../../server/sms";
import { MemoryStorage } from "../../server/storage";
import { verifyOtp, requestOtp } from "../../server/auth/otp";
import { uuidv7 } from "../../server/lib/uuid7";

export interface TestKit {
  c: Container;
  store: MemoryStore;
  sms: MockSmsProvider;
  storage: MemoryStorage;
  logs: string[];
  clock: { now: Date; advance(ms: number): void };
}

export function makeKit(envOverride: Partial<Env> = {}): TestKit {
  const env: Env = { ...validateEnv({ APP_ENV: "test", APP_URL: "http://localhost:3000", SMS_PROVIDER: "mock", CRON_SECRET: "cron-secret-value" }), ...envOverride };
  const clock = {
    now: new Date("2026-11-09T10:00:00Z"),
    advance(ms: number) {
      this.now = new Date(this.now.getTime() + ms);
    },
  };
  const store = new MemoryStore();
  const sms = new MockSmsProvider();
  const storage = new MemoryStorage();
  const logs: string[] = [];
  const c: Container = {
    env,
    store,
    limiter: new MemoryRateLimiter(() => clock.now.getTime()),
    sms,
    storage,
    secrets: loadSecrets({ ...env, otpPepper: env.otpPepper ?? "t".repeat(40), sessionPepper: env.sessionPepper ?? "s".repeat(40), fieldEncryptionKey: env.fieldEncryptionKey ?? Buffer.alloc(32, 9).toString("base64") }),
    now: () => clock.now,
    log: createLogger({ level: "debug", sink: (l) => logs.push(l) }),
  };
  return { c, store, sms, storage, logs, clock };
}

let ipCounter = 0;
export const uniqueIp = () => `10.0.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

/** ورود کامل با OTP و برگرداندن نشست */
export async function loginAs(kit: TestKit, phone: string, role: "student" | "moderator" | "admin" = "student") {
  const ip = uniqueIp();
  const req = await requestOtp(kit.c, { phone, ip });
  if (req.status !== "sent") throw new Error("request failed: " + req.status);
  const code = kit.sms.outbox[kit.sms.outbox.length - 1]!.code;
  const r = await verifyOtp(kit.c, { phone, code, ip, userAgent: "test-agent" });
  if (r.status !== "ok") throw new Error("verify failed: " + r.status);
  if (role !== "student") r.user.role = role; // MemoryStore: همان شیء ذخیره‌شده
  kit.store.users.get(r.user.id)!.role = role;
  return { user: kit.store.users.get(r.user.id)!, token: r.session.token, cookie: `hs_session=${r.session.token}` };
}

export async function seedUniversity(kit: TestKit, name = "دانشگاه تهران", active = true) {
  const id = uuidv7();
  kit.store.universities.set(id, { id, nameFa: name, city: "تهران", isActive: active });
  return id;
}
