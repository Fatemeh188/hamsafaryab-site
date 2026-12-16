/* eslint-disable no-undef */
/**
 * Service Worker همسفریاب — سیاست کش امن (T18)
 *
 * فقط «پوسته‌ی ایستا» کش می‌شود: /_next/static، /icons، /fonts و صفحه‌ی /offline.
 * هرگز کش نمی‌شود: /api/*، صفحات احرازشده/HTML، پیام‌ها، OTP، مدارک، هر درخواست غیر GET.
 * نسخه از پارامتر ?v= در آدرس اسکریپت می‌آید؛ با هر استقرار جدید، SW جدید نصب می‌شود.
 * به‌روزرسانی: SW جدید «در انتظار» می‌ماند تا کاربر از طریق پیام SKIP_WAITING تأیید کند.
 */

const OFFLINE_URL = "/offline";
const PRECACHE_URLS = [OFFLINE_URL, "/manifest.webmanifest", "/icons/icon-192.png"];
const CACHE_PREFIX = "hs-static-";

const STATIC_PREFIXES = ["/_next/static/", "/icons/", "/fonts/"];

/** آیا این درخواست مجاز به ذخیره در کش ایستا است؟ (تابع خالص و قابل تست) */
function shouldCache(requestUrl, method, origin) {
  if (method !== "GET") return false;
  let url;
  try {
    url = new URL(requestUrl, origin);
  } catch (e) {
    return false;
  }
  if (url.origin !== origin) return false;
  if (url.search && url.pathname.indexOf("/_next/static/") !== 0) return false;
  return STATIC_PREFIXES.some(function (p) {
    return url.pathname.indexOf(p) === 0;
  });
}

function cacheName(version) {
  return CACHE_PREFIX + version;
}

if (typeof self !== "undefined" && typeof self.addEventListener === "function") {
  const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
  const CACHE = cacheName(VERSION);

  self.addEventListener("install", function (event) {
    event.waitUntil(
      caches
        .open(CACHE)
        .then(function (cache) {
          return cache.addAll(PRECACHE_URLS);
        })
        .catch(function () {
          /* نصب نباید به‌خاطر کش شکست بخورد */
        }),
    );
  });

  self.addEventListener("activate", function (event) {
    event.waitUntil(
      caches
        .keys()
        .then(function (keys) {
          return Promise.all(
            keys
              .filter(function (k) {
                return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE;
              })
              .map(function (k) {
                return caches.delete(k);
              }),
          );
        })
        .then(function () {
          return self.clients.claim();
        }),
    );
  });

  self.addEventListener("message", function (event) {
    const data = event.data || {};
    if (data.type === "SKIP_WAITING") self.skipWaiting();
    if (data.type === "CLEAR_CACHES") {
      // هنگام خروج از حساب (دستگاه مشترک)
      event.waitUntil(
        caches.keys().then(function (keys) {
          return Promise.all(
            keys.map(function (k) {
              return caches.delete(k);
            }),
          );
        }),
      );
    }
  });

  self.addEventListener("fetch", function (event) {
    const request = event.request;
    const origin = self.location.origin;

    // ناوبری: همیشه از شبکه؛ فقط هنگام قطع اینترنت صفحه‌ی آفلاین ایستا نمایش داده می‌شود
    if (request.mode === "navigate") {
      event.respondWith(
        fetch(request).catch(function () {
          return caches.match(OFFLINE_URL).then(function (r) {
            return r || new Response("آفلاین", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
          });
        }),
      );
      return;
    }

    if (!shouldCache(request.url, request.method, origin)) return; // شبکه‌ی عادی؛ هیچ ذخیره‌ای نیست

    event.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match(request).then(function (hit) {
          if (hit) return hit;
          return fetch(request).then(function (res) {
            if (res.ok && res.type === "basic") cache.put(request, res.clone());
            return res;
          });
        });
      }),
    );
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { shouldCache, cacheName, STATIC_PREFIXES, OFFLINE_URL, PRECACHE_URLS };
}
