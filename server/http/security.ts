import type { AppEnv } from "../../lib/env";

/** نام کوکی: در preview/production با پیشوند __Host- (نیازمند Secure و Path=/ و بدون Domain) */
export function sessionCookieName(appEnv: AppEnv): string {
  return appEnv === "production" || appEnv === "preview" ? "__Host-hs_session" : "hs_session";
}

const isSecure = (appEnv: AppEnv): boolean => appEnv === "production" || appEnv === "preview";

export function buildSessionCookie(appEnv: AppEnv, token: string, expiresAt: Date): string {
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  return [
    `${sessionCookieName(appEnv)}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${expiresAt.toUTCString()}`,
    `Max-Age=${maxAge}`,
    ...(isSecure(appEnv) ? ["Secure"] : []),
  ].join("; ");
}

export function buildClearCookie(appEnv: AppEnv): string {
  return [`${sessionCookieName(appEnv)}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Expires=Thu, 01 Jan 1970 00:00:00 GMT", "Max-Age=0", ...(isSecure(appEnv) ? ["Secure"] : [])].join("; ");
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!(k in out)) out[k] = v; // اولین مقدار معتبر است
  }
  return out;
}

export function getSessionToken(request: Request, appEnv: AppEnv): string | null {
  return parseCookies(request.headers.get("cookie"))[sessionCookieName(appEnv)] ?? null;
}

/** IP کلاینت؛ روی Vercel هدر x-forwarded-for توسط پلتفرم تنظیم می‌شود (اولین مقدار) */
export function getClientIp(request: Request): string {
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim().slice(0, 64);
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return (xff.split(",")[0] ?? "").trim().slice(0, 64) || "0.0.0.0";
  return "0.0.0.0";
}

/**
 * دفاع CSRF برای درخواست‌های تغییردهنده (کوکی SameSite=Lax + بررسی Origin/Fetch-Metadata).
 * مجاز: Origin هم‌میزبان با درخواست یا برابر APP_URL؛ یا (بدون Origin) Sec-Fetch-Site از same-origin/none.
 * بدون هیچ‌کدام ⇒ رد.
 */
export function isSameOriginRequest(request: Request, appUrl: string): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;

  const origin = request.headers.get("origin");
  if (origin) {
    let o: URL;
    try {
      o = new URL(origin);
    } catch {
      return false;
    }
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    let appOrigin = "";
    try {
      appOrigin = new URL(appUrl).origin;
    } catch {
      /* ignore */
    }
    return o.origin === appOrigin || (!!host && o.host === host);
  }
  const site = request.headers.get("sec-fetch-site");
  return site === "same-origin" || site === "none";
}
