import { NESHAN_CSP } from "../map";

/**
 * سیاست CSP (تابع خالص و قابل تست). proxy.ts برای هر درخواست با nonce تازه آن را می‌سازد.
 * نقشه: فقط وقتی `opts.map` روشن باشد (MAP_PROVIDER=neshan + کلید وب معتبر) سه مورد اضافه می‌شود: style-src از static.neshan.org،
 * connect-src از *.neshan.org و worker-src blob:. script-src دست‌نخورده می‌ماند چون با strict-dynamic اسکریپتِ بارگذاری‌شده از اسکریپت nonce‌دار مجاز است.
 * محدودیت شناخته‌شده: style-src ناچار 'unsafe-inline' دارد (استایل درون‌خطی React/Next)؛ اسکریپت‌ها strict-dynamic + nonce هستند.
 */
export function buildCsp(nonce: string, isDev: boolean, opts: { map?: boolean } = {}): string {
  const map = opts.map === true;
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'unsafe-inline'${map ? ` ${NESHAN_CSP.style}` : ""}`,
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${map ? ` ${NESHAN_CSP.connect}` : ""}${isDev ? " ws: wss:" : ""}`,
    "manifest-src 'self'",
    `worker-src 'self'${map ? " blob:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/** مسیرهای نیازمند ورود/حساس: هرگز در کش مرورگر/CDN/پراکسی ذخیره نشوند (T18) */
export const PRIVATE_PATH_PREFIXES = ["/dashboard", "/profile", "/messages", "/notifications", "/requests", "/rides/mine", "/rides/new", "/vehicles", "/verification", "/onboarding", "/groups/new", "/admin", "/auth", "/drivers", "/s"] as const;
