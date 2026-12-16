import type { Logger } from "../../lib/log";
import type { Container } from "../auth/context";
import { authenticate } from "../auth/session";
import { getSessionToken, isSameOriginRequest } from "./security";
import type { UserRecord } from "../auth/ports";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra?: { retryAfterSec?: number; fields?: Record<string, string> },
  ) {
    super(message);
    this.name = "HttpError";
  }
}

const BASE_HEADERS = { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff" };

export function json(body: unknown, init: { status?: number; headers?: Record<string, string>; cookies?: string[] } = {}): Response {
  const h = new Headers({ "Content-Type": "application/json; charset=utf-8", ...BASE_HEADERS, ...init.headers });
  for (const c of init.cookies ?? []) h.append("Set-Cookie", c);
  return new Response(JSON.stringify(body), { status: init.status ?? 200, headers: h });
}

export function errorResponse(e: HttpError, requestId: string): Response {
  const headers: Record<string, string> = {};
  if (e.extra?.retryAfterSec) headers["Retry-After"] = String(e.extra.retryAfterSec);
  return json(
    { error: { code: e.code, message: e.message, ...(e.extra?.fields ? { fields: e.extra.fields } : {}) }, requestId },
    { status: e.status, headers: { ...headers, "x-request-id": requestId } },
  );
}

export function requestIdOf(request: Request): string {
  const incoming = request.headers.get("x-request-id");
  return incoming && /^[A-Za-z0-9-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
}

/** بدنه‌ی JSON با سقف حجم و بررسی Content-Type */
export async function readJson(request: Request, maxBytes = 16 * 1024): Promise<unknown> {
  const ct = request.headers.get("content-type") ?? "";
  if (!ct.toLowerCase().includes("application/json")) throw new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "نوع محتوا باید JSON باشد");
  const len = Number(request.headers.get("content-length") ?? "0");
  if (len > maxBytes) throw new HttpError(413, "PAYLOAD_TOO_LARGE", "حجم درخواست زیاد است");
  const text = await request.text();
  if (Buffer.byteLength(text) > maxBytes) throw new HttpError(413, "PAYLOAD_TOO_LARGE", "حجم درخواست زیاد است");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "INVALID_JSON", "قالب درخواست نامعتبر است");
  }
}

export interface RouteContext {
  c: Container;
  request: Request;
  requestId: string;
  log: Logger;
}

/** پوشش مشترک route handlerها: شناسه‌ی همبستگی، CSRF، خطای ساخت‌یافته، بدون افشای جزئیات داخلی */
export function route(getContainer: () => Promise<Container>, handler: (ctx: RouteContext) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const requestId = requestIdOf(request);
    let c: Container | undefined;
    try {
      c = await getContainer();
      if (!isSameOriginRequest(request, c.env.appUrl)) throw new HttpError(403, "CSRF_REJECTED", "درخواست نامعتبر است");
      const res = await handler({ c, request, requestId, log: c.log.child({ requestId }) });
      res.headers.set("x-request-id", requestId);
      return res;
    } catch (e) {
      if (e instanceof HttpError) return errorResponse(e, requestId);
      (c?.log ?? console).error?.("request.unhandled", { requestId, err: e instanceof Error ? { name: e.name } : "unknown" } as never);
      return errorResponse(new HttpError(500, "INTERNAL", "خطای داخلی رخ داد. لطفاً دوباره تلاش کنید."), requestId);
    }
  };
}

export async function requireUser(c: Container, request: Request): Promise<UserRecord> {
  const auth = await authenticate(c, getSessionToken(request, c.env.appEnv));
  if (!auth) throw new HttpError(401, "UNAUTHENTICATED", "ابتدا وارد حساب خود شوید");
  return auth.user;
}

/** برای مسیرهای عمومی که با ورود، داده‌ی بیشتری برمی‌گردانند */
export async function optionalUser(c: Container, request: Request): Promise<UserRecord | null> {
  const auth = await authenticate(c, getSessionToken(request, c.env.appEnv));
  return auth ? auth.user : null;
}

/** مسیرهای پویا (`[id]`): Next 16 مقدار `params` را Promise می‌دهد */
export function routeWithParams<P extends Record<string, string>>(
  getContainer: () => Promise<Container>,
  handler: (ctx: RouteContext & { params: P }) => Promise<Response>,
) {
  return async (request: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    const params = await ctx.params;
    return route(getContainer, (rc) => handler({ ...rc, params }))(request);
  };
}
