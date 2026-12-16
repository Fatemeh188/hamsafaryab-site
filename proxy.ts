import { NextResponse, type NextRequest } from "next/server";
import { mapConfigFromSource } from "./lib/map";
import { buildCsp } from "./lib/security/csp";

/**
 * Next.js 16: proxy.ts جایگزین middleware.ts است.
 * - CSP با nonce (script-src 'strict-dynamic')
 * - شناسه‌ی همبستگی x-request-id برای لاگ
 * سیاست در lib/security/csp.ts تعریف و تست شده است (style-src ناچار 'unsafe-inline' دارد؛ در گزارش ریسک ثبت شده).
 */
export function proxy(request: NextRequest) {
  const isDev = process.env.NODE_ENV !== "production";
  const nonce = btoa(crypto.randomUUID());
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();

  const csp = buildCsp(nonce, isDev, { map: mapConfigFromSource({ MAP_PROVIDER: process.env.MAP_PROVIDER, NESHAN_WEB_KEY: process.env.NESHAN_WEB_KEY }).mode === "neshan" });

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("x-request-id", requestId);
  headers.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("x-request-id", requestId);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
