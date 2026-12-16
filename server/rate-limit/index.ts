export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  /** یک رویداد ثبت می‌کند و می‌گوید مجاز بود یا نه (پنجره‌ی ثابت). */
  hit(key: string, limit: number, windowSec: number): Promise<RateLimitResult>;
}

/** برای تست و توسعه‌ی محلی؛ در production از Redis استفاده می‌شود (حافظه بین instanceها مشترک نیست). */
export class MemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly now: () => number = Date.now) {}

  async hit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
    const t = this.now();
    let b = this.buckets.get(key);
    if (!b || b.resetAt <= t) {
      b = { count: 0, resetAt: t + windowSec * 1000 };
      this.buckets.set(key, b);
    }
    b.count += 1;
    const retryAfterSec = Math.max(1, Math.ceil((b.resetAt - t) / 1000));
    return { allowed: b.count <= limit, remaining: Math.max(0, limit - b.count), retryAfterSec };
  }
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/**
 * Upstash Redis (REST pipeline): INCR + EXPIRE NX + TTL.
 * **Fail-closed:** با خطای Redis درخواست رد می‌شود (جلوگیری از سوءاستفاده‌ی هزینه‌ی پیامک).
 */
export class UpstashRateLimiter implements RateLimiter {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike,
  ) {}

  async hit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
    const k = `hs:rl:${key}`;
    try {
      const res = await this.fetchImpl(`${this.url.replace(/\/$/, "")}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
        body: JSON.stringify([["INCR", k], ["EXPIRE", k, String(windowSec), "NX"], ["TTL", k]]),
      });
      if (!res.ok) throw new Error("redis http");
      const out = (await res.json()) as Array<{ result?: number }>;
      const count = Number(out[0]?.result);
      const ttl = Number(out[2]?.result);
      if (!Number.isFinite(count)) throw new Error("redis shape");
      return { allowed: count <= limit, remaining: Math.max(0, limit - count), retryAfterSec: ttl > 0 ? ttl : windowSec };
    } catch {
      return { allowed: false, remaining: 0, retryAfterSec: 30 };
    }
  }
}
