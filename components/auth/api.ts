export interface ApiError {
  status: number;
  code: string;
  message: string;
  fields?: Record<string, string>;
  retryAfterSec?: number;
}

/** فراخوانی API همان‌مبدأ؛ خطاها به‌صورت ApiError پرتاب می‌شوند (پیام فارسی آماده‌ی نمایش) */
export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      credentials: "same-origin",
      headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw { status: 0, code: "NETWORK", message: "ارتباط با سرور برقرار نشد. اینترنت خود را بررسی کنید." } satisfies ApiError;
  }
  const data = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null;
  if (!res.ok) {
    throw {
      status: res.status,
      code: data?.error?.code ?? "UNKNOWN",
      message: data?.error?.message ?? "خطایی رخ داد. دوباره تلاش کنید.",
      fields: data?.error?.fields,
      retryAfterSec: Number(res.headers.get("retry-after")) || undefined,
    } satisfies ApiError;
  }
  return data as T;
}
