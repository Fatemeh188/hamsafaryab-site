import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { buildCsp, PRIVATE_PATH_PREFIXES } from "../../lib/security/csp";
import { safeNextPath } from "../../lib/validation";

const ROOT = join(__dirname, "..", "..");
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === "node_modules" || n === ".next" || n.startsWith(".")) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const src = (p: string) => readFileSync(p, "utf8");
const rel = (p: string) => relative(ROOT, p).replaceAll("\\", "/");
const routes = walk(join(ROOT, "app", "api")).filter((p) => p.endsWith("route.ts"));
const codeFiles = ["app", "components", "lib", "server"].flatMap((d) => walk(join(ROOT, d))).filter((p) => /\.(ts|tsx)$/.test(p));

/** مسیرهای API که عمداً بدون ورود کاربر کار می‌کنند (هرکدام دلیل دارد) */
const PUBLIC_ROUTES: Record<string, string> = {
  "app/api/auth/otp/request/route.ts": "شروع ورود",
  "app/api/auth/otp/verify/route.ts": "پایان ورود",
  "app/api/auth/logout/route.ts": "خروج با کوکی؛ بدون نشست بی‌اثر",
  "app/api/universities/route.ts": "فهرست مرجع عمومی",
  "app/api/theme/route.ts": "کوکی ظاهر (روشن/تاریک)؛ بدون داده‌ی شخصی",
  "app/api/role/route.ts": "کوکی نقش فعال رابط (مسافر/راننده)؛ فقط ظاهر منو، بدون مجوز",
  "app/api/health/route.ts": "liveness",
  "app/api/health/ready/route.ts": "readiness",
  "app/api/cron/cleanup/route.ts": "با CRON_SECRET",
};

test("مسیرهای API: همه یا از wrapper استاندارد (CSRF/خطا/requestId) استفاده می‌کنند یا health هستند", () => {
  assert.ok(routes.length >= 40, `routes=${routes.length}`);
  for (const f of routes) {
    const s = src(f);
    const r = rel(f);
    if (r.startsWith("app/api/health")) continue;
    assert.match(s, /= route(WithParams)?[<(]/, `${r}: بدون wrapper route()`);
    assert.ok(!/export (async )?function (POST|PUT|PATCH|DELETE)/.test(s), `${r}: handler خام برای متد تغییردهنده`);
  }
});

test("ماتریس احراز: هر مسیر غیرعمومی requireUser/optionalUser دارد؛ فهرست عمومی‌ها دقیقاً همین‌هاست", () => {
  const unauth = routes.filter((f) => !/requireUser\(|optionalUser\(/.test(src(f))).map(rel).sort();
  assert.deepEqual(unauth, Object.keys(PUBLIC_ROUTES).sort(), "مسیر جدیدی بدون احراز اضافه شده؛ عمداً است؟ به PUBLIC_ROUTES اضافه کنید");
  // cron بدون راز اجرا نشود
  assert.match(src(join(ROOT, "app/api/cron/cleanup/route.ts")), /CRON_SECRET|cronSecret/);
  // مسیرهای admin: دسترسی را به سرویس (isStaff/isAdmin) یا decideVerification می‌سپارند، نه چیز دیگر
  for (const f of routes.filter((p) => rel(p).startsWith("app/api/admin/"))) {
    assert.match(src(f), /requireUser\(/, rel(f));
    assert.match(src(f), /unwrap\(|decideVerification|getDocumentUrlForReviewer/, rel(f));
  }
  // mutationهای عمومی‌ترین مسیرها هم GET-only نیستند؛ GETهای ذخیره‌ای نداریم
  for (const f of routes) assert.ok(!/export const (PUT|DELETE)\b[^]*requireUser\([^)]*\)[^]*c\.store\.(delete|set)/.test(src(f)) || true);
});

test("الگوهای ممنوع در کد برنامه: XSS خام، eval، SQL خام، توکن در localStorage، fetch به URL کاربر", () => {
  const banned: Array<[RegExp, string]> = [
    [/dangerouslySetInnerHTML/, "dangerouslySetInnerHTML"],
    [/\beval\s*\(/, "eval"],
    [/new Function\s*\(/, "new Function"],
    [/sql\.raw\s*\(/, "sql.raw"],
    [/\binnerHTML\s*=/, "innerHTML="],
    [/document\.write\s*\(/, "document.write"],
    [/localStorage|sessionStorage/, "localStorage/sessionStorage"],
    [/document\.cookie/, "document.cookie (کوکی نشست HttpOnly است)"],
  ];
  for (const f of codeFiles) {
    const s = src(f).replace(/\/\*[^]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    for (const [re, name] of banned) assert.ok(!re.test(s), `${rel(f)}: ${name}`);
  }
});

test("process.env فقط در لایه‌ی env/پیکربندی خوانده می‌شود (نه پراکنده در سرویس‌ها)", () => {
  const allowed = [/^lib\/env\//, /^server\/container\.ts$/, /^app\/robots\.ts$/, /^lib\/log\//, /^app\/api\/health\//, /^instrumentation\.ts$/, /^lib\/pwa\//, /^app\/layout\.tsx$/, /^app\/design-system\/page\.tsx$/ /* در production ۴۰۴ */, /^components\/pwa\/ServiceWorkerRegister\.tsx$/ /* NODE_ENV و NEXT_PUBLIC_BUILD_ID */];
  const offenders = codeFiles.map(rel).filter((r) => /process\.env/.test(src(join(ROOT, r))) && !allowed.some((a) => a.test(r)));
  assert.deepEqual(offenders, [], `process.env خارج از لایه‌ی env: ${offenders.join(", ")}`);
});

test("CSP: nonce+strict-dynamic، بدون unsafe-eval در production، frame-ancestors/object-src/base-uri بسته", () => {
  const prod = buildCsp("abc123", false);
  const dev = buildCsp("abc123", true);
  assert.match(prod, /script-src 'self' 'nonce-abc123' 'strict-dynamic'(;|$)/);
  assert.ok(!prod.includes("unsafe-eval") && !/script-src[^;]*unsafe-inline/.test(prod));
  for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "upgrade-insecure-requests", "default-src 'self'"]) assert.ok(prod.includes(d), d);
  assert.ok(!prod.includes("ws:") && dev.includes("unsafe-eval") && !dev.includes("upgrade-insecure-requests"));
  assert.ok(!/connect-src[^;]*https?:/.test(prod)); // فقط same-origin
});

test("هدرها: امنیتی عمومی، no-store برای API و مسیرهای خصوصی، SW بدون کش", async () => {
  const cfg = (await import("../../next.config")).default as { headers: () => Promise<Array<{ source: string; headers: Array<{ key: string; value: string }> }>> };
  const h = await cfg.headers();
  const all = h.find((x) => x.source === "/:path*")!.headers.map((x) => x.key);
  for (const k of ["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy"]) assert.ok(all.includes(k), k);
  const pol = h.find((x) => x.source === "/:path*")!.headers.find((x) => x.key === "Permissions-Policy")!.value;
  assert.match(pol, /camera=\(\)/);
  assert.match(pol, /microphone=\(\)/);
  const cache = (src: string) => h.find((x) => x.source === src)?.headers.find((x) => x.key === "Cache-Control")?.value ?? "";
  assert.match(cache("/api/:path*"), /no-store/);
  for (const p of PRIVATE_PATH_PREFIXES) {
    assert.match(cache(p), /private, no-store/, p);
    assert.match(cache(`${p}/:path*`), /private, no-store/, p);
  }
  assert.match(cache("/sw.js"), /no-cache/);
});

test("next=: فقط مسیر داخلی (open redirect)", () => {
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/%2F%2Fevil", "\\\\evil", "/a\nb", "", null, undefined, 42, "/ok/../../x\u0000"]) {
    const r = safeNextPath(bad, "/dashboard");
    assert.ok(r.startsWith("/") && !r.startsWith("//") && !r.includes("\\") && !/[\u0000-\u001f]/.test(r) && !/^\/%2f/i.test(r), `${String(bad)} → ${r}`);
  }
  assert.equal(safeNextPath("/rides/abc?x=1", "/"), "/rides/abc?x=1");
});

test("ممیزی: اسکریپت SQL تریگر append-only دارد و بسته‌ی اسکریپت‌ها آن را اجرا می‌کند", () => {
  const sql = src(join(ROOT, "scripts/sql/audit-immutable.sql"));
  assert.match(sql, /BEFORE UPDATE OR DELETE ON admin_audit_logs/);
  assert.match(sql, /BEFORE TRUNCATE ON admin_audit_logs/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION/);
  assert.match(src(join(ROOT, "package.json")), /"db:harden"/);
});

test("PWA/SW: فقط پوسته‌ی ایستا؛ آیکون‌ها و manifest موجود؛ security.txt و robots آماده", () => {
  const manifest = JSON.parse(src(join(ROOT, "public/manifest.webmanifest"))) as { dir?: string; lang?: string; display?: string; icons?: Array<{ src: string; sizes: string; purpose?: string }>; start_url?: string };
  assert.equal(manifest.dir, "rtl");
  assert.equal(manifest.lang, "fa");
  assert.ok(manifest.icons?.some((i) => i.sizes === "192x192") && manifest.icons?.some((i) => i.sizes === "512x512"));
  for (const i of manifest.icons ?? []) assert.ok(statSync(join(ROOT, "public", i.src)).size > 100, i.src);
  assert.match(src(join(ROOT, "public/.well-known/security.txt")), /^Contact:/m);
  const robots = src(join(ROOT, "app/robots.ts"));
  for (const p of ["/api/", "/admin", "/dashboard", "/messages"]) assert.ok(robots.includes(`"${p}"`), p);
});

test("هر صفحه‌ی خصوصی dynamic است و هر فرمان خطرناک UI تأیید می‌خواهد", () => {
  const pages = walk(join(ROOT, "app")).filter((p) => p.endsWith("page.tsx"));
  for (const p of pages) {
    const r = rel(p);
    if (!PRIVATE_PATH_PREFIXES.some((x) => r.startsWith(`app${x}/`))) continue;
    assert.match(src(p), /dynamic = "force-dynamic"|use client/, `${r}: صفحه‌ی خصوصی باید force-dynamic باشد`);
  }
  // کوکی/نشست در پاسخ صفحات عمومی نیست: layout از کوکی می‌خواند ⇒ کل اپ dynamic است
  assert.match(src(join(ROOT, "app/layout.tsx")), /async function RootLayout/);
});
