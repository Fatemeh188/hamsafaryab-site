import { randomToken, sha256Hex } from "../crypto";
import { hmacHex } from "../crypto";
import { uuidv7 } from "../lib/uuid7";
import type { Container } from "./context";
import type { UserRecord } from "./ports";

export const SESSION_POLICY = {
  ttlDays: 30, // لغزان
  absoluteDays: 90, // سقف مطلق از لحظه‌ی ورود
  touchEveryMs: 10 * 60 * 1000,
} as const;

const DAY = 86_400_000;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/; // ۳۲ بایت base64url

export interface CreatedSession {
  token: string;
  expiresAt: Date;
}

type Deps = Pick<Container, "store" | "secrets" | "now">;

/** توکن تصادفی ۲۵۶ بیتی؛ فقط SHA-256 آن در دیتابیس ذخیره می‌شود (نشت DB ⇒ نشست قابل‌استفاده نیست). */
export async function createSession(c: Deps, input: { userId: string; userAgent: string; ip: string }): Promise<CreatedSession> {
  const now = c.now();
  const token = randomToken(32);
  const expiresAt = new Date(now.getTime() + SESSION_POLICY.ttlDays * DAY);
  await c.store.createSession({
    id: uuidv7(now.getTime()),
    userId: input.userId,
    tokenHash: sha256Hex(token),
    userAgentHash: hmacHex(c.secrets.fingerprintKey, input.userAgent.slice(0, 300)),
    ipHash: hmacHex(c.secrets.fingerprintKey, input.ip),
    createdAt: now,
    lastUsedAt: now,
    expiresAt,
    revokedAt: null,
  });
  return { token, expiresAt };
}

export interface AuthenticatedSession {
  user: UserRecord;
  sessionId: string;
}

export async function authenticate(c: Deps, token: string | null | undefined): Promise<AuthenticatedSession | null> {
  if (!token || !TOKEN_RE.test(token)) return null;
  const now = c.now();
  const s = await c.store.findSessionByTokenHash(sha256Hex(token));
  if (!s || s.revokedAt || s.expiresAt <= now) return null;
  if (now.getTime() - s.createdAt.getTime() > SESSION_POLICY.absoluteDays * DAY) return null;

  const user = await c.store.findUserById(s.userId);
  if (!user || user.status !== "active") return null;

  if (now.getTime() - s.lastUsedAt.getTime() > SESSION_POLICY.touchEveryMs) {
    const hardCap = s.createdAt.getTime() + SESSION_POLICY.absoluteDays * DAY;
    const next = Math.min(now.getTime() + SESSION_POLICY.ttlDays * DAY, hardCap);
    await c.store.touchSession(s.id, now, new Date(next));
  }
  return { user, sessionId: s.id };
}

export async function revokeByToken(c: Deps, token: string | null | undefined): Promise<void> {
  if (!token || !TOKEN_RE.test(token)) return;
  const s = await c.store.findSessionByTokenHash(sha256Hex(token));
  if (s) await c.store.revokeSession(s.id, c.now());
}

export async function revokeAllForUser(c: Deps, userId: string): Promise<void> {
  await c.store.revokeAllSessions(userId, c.now());
}
