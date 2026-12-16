import type { NextConfig } from "next";

import { PRIVATE_PATH_PREFIXES } from "./lib/security/csp";

const isProd = process.env.NODE_ENV === "production";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.BUILD_ID ?? "dev",
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // هیچ پاسخ API نباید کش شود
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }] },
      // صفحات احرازشده/حساس هرگز کش نشوند (T18)
      ...PRIVATE_PATH_PREFIXES.map((p) => ({ source: `${p}/:path*`, headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }] })),
      ...PRIVATE_PATH_PREFIXES.map((p) => ({ source: p, headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }] })),
      // Service Worker همیشه تازه بررسی شود
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
