/**
 * لاگ ساختاریافته‌ی JSON با حذف داده‌ی حساس (T16).
 * کلیدهای حساس و الگوهای شماره موبایل/توکن همیشه ردکت می‌شوند.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

const SENSITIVE_KEY =
  /^(phone|mobile|otp|code|token|password|pass|secret|authorization|cookie|set-cookie|plate|student_?number|lat|lng|latitude|longitude|pepper|key|national_?id)$/i;

const PHONE_RE = /(?:\+98|0098|98|0)?9\d{9}/g;
const BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi;

export const REDACTED = "[REDACTED]";

function redactString(s: string): string {
  return s.replace(BEARER_RE, "$1 [REDACTED]").replace(PHONE_RE, "[PHONE]");
}

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[DEPTH]";
  if (value == null) return value;
  if (typeof value === "string") return redactString(value);
  if (typeof value !== "object") return value;
  if (value instanceof Error) {
    return { name: value.name, message: redactString(value.message) };
  }
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEY.test(k) ? REDACTED : redact(v, depth + 1);
  }
  return out;
}

export interface LogSink {
  (line: string): void;
}

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export function createLogger(opts: { level?: LogLevel; sink?: LogSink; base?: Record<string, unknown> } = {}) {
  const min = ORDER[opts.level ?? "info"];
  const sink: LogSink = opts.sink ?? ((l) => process.stdout.write(l + "\n"));
  const base = opts.base ?? {};

  function emit(level: LogLevel, msg: string, fields?: Record<string, unknown>) {
    if (ORDER[level] < min) return;
    const line = {
      level,
      time: new Date().toISOString(),
      msg: redactString(msg),
      ...(redact(base) as object),
      ...(fields ? (redact(fields) as object) : {}),
    };
    sink(JSON.stringify(line));
  }

  return {
    debug: (m: string, f?: Record<string, unknown>) => emit("debug", m, f),
    info: (m: string, f?: Record<string, unknown>) => emit("info", m, f),
    warn: (m: string, f?: Record<string, unknown>) => emit("warn", m, f),
    error: (m: string, f?: Record<string, unknown>) => emit("error", m, f),
    child: (extra: Record<string, unknown>) =>
      createLogger({ level: opts.level, sink, base: { ...base, ...extra } }),
  };
}

export type Logger = ReturnType<typeof createLogger>;
