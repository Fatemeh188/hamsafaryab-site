import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";
import type { Env } from "../../lib/env";
import { presignUrl } from "./sigv4";

export interface StorageProvider {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** URL کوتاه‌مدت برای خواندن (فقط ناظر/ادمین؛ هر صدور در لاگ ممیزی ثبت می‌شود) */
  getSignedUrl(key: string, ttlSec: number): Promise<string>;
  delete(key: string): Promise<void>;
}

/** کلید باید فقط از کاراکترهای امن تشکیل شده باشد (جلوگیری از path traversal) */
export function assertSafeKey(key: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9/_\-.]{0,200}$/.test(key) || key.includes("..") || key.includes("//")) {
    throw new Error("کلید ذخیره‌سازی نامعتبر است");
  }
}

export class MemoryStorage implements StorageProvider {
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();
  async put(key: string, body: Buffer, contentType: string) {
    assertSafeKey(key);
    this.objects.set(key, { body, contentType });
  }
  async getSignedUrl(key: string, ttlSec: number) {
    assertSafeKey(key);
    return `memory://${key}?ttl=${ttlSec}`;
  }
  async delete(key: string) {
    this.objects.delete(key);
  }
}

/** فقط توسعه‌ی محلی: فایل‌ها با مجوز ۰۶۰۰ زیر `.data/uploads` (در .gitignore) */
export class LocalFsStorage implements StorageProvider {
  constructor(private readonly root: string) {}
  private pathFor(key: string): string {
    assertSafeKey(key);
    const full = normalize(join(this.root, key));
    if (!full.startsWith(normalize(this.root) + sep)) throw new Error("مسیر نامعتبر");
    return full;
  }
  async put(key: string, body: Buffer) {
    const full = this.pathFor(key);
    await mkdir(dirname(full), { recursive: true, mode: 0o700 });
    await writeFile(full, body, { mode: 0o600 });
  }
  async getSignedUrl(key: string) {
    return `file://${this.pathFor(key)}`;
  }
  async delete(key: string) {
    await rm(this.pathFor(key), { force: true });
  }
  async read(key: string): Promise<Buffer> {
    return readFile(this.pathFor(key));
  }
}

type FetchLike = (url: string, init: { method: string; body?: Buffer; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number }>;

export interface S3Config {
  endpoint: string; // https://<account>.r2.cloudflarestorage.com  یا  https://s3.amazonaws.com
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/**
 * S3 سازگار (path-style: https://endpoint/bucket/key). بارگذاری توسط خود سرور انجام می‌شود (نه مرورگر).
 * ⚠️ امضای SigV4 با بردار آزمون رسمی AWS راستی‌آزمایی شده؛ ارتباط واقعی با R2/S3 تأییدنشده است.
 */
export class S3Storage implements StorageProvider {
  constructor(
    private readonly cfg: S3Config,
    private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private url(method: "GET" | "PUT" | "DELETE", key: string, ttl: number): string {
    assertSafeKey(key);
    const ep = new URL(this.cfg.endpoint);
    return presignUrl({
      method,
      host: ep.host,
      path: `/${this.cfg.bucket}/${key}`,
      region: this.cfg.region,
      accessKeyId: this.cfg.accessKeyId,
      secretAccessKey: this.cfg.secretAccessKey,
      expiresSec: ttl,
      now: this.now(),
    });
  }

  async put(key: string, body: Buffer, contentType: string) {
    const res = await this.fetchImpl(this.url("PUT", key, 60), { method: "PUT", body, headers: { "Content-Type": contentType } });
    if (!res.ok) throw new Error(`ذخیره‌سازی ناموفق (${res.status})`);
  }
  async getSignedUrl(key: string, ttlSec: number) {
    return this.url("GET", key, Math.min(Math.max(ttlSec, 1), 300));
  }
  async delete(key: string) {
    const res = await this.fetchImpl(this.url("DELETE", key, 60), { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new Error(`حذف ناموفق (${res.status})`);
  }
}

export function createStorage(env: Env): StorageProvider {
  if (env.storageProvider === "memory") return new MemoryStorage();
  if (env.storageProvider === "local") return new LocalFsStorage(join(process.cwd(), ".data", "uploads"));
  const s = env.storage;
  if (!s.endpoint || !s.bucketPrivate || !s.accessKeyId || !s.secretAccessKey) {
  if (env.appEnv === "preview" && env.mockSmsEnabled) return new MemoryStorage();
  throw new Error("پیکربندی S3 ناقص است");
}
  return new S3Storage({ endpoint: s.endpoint, region: s.region, bucket: s.bucketPrivate, accessKeyId: s.accessKeyId, secretAccessKey: s.secretAccessKey });
}
