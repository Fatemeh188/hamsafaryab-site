import { sha256Hex } from "../crypto";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // زیر سقف ۴٫۵MB بدنه‌ی توابع Vercel
export const MAX_DIMENSION = 1600;

export type ImageKind = "jpeg" | "png" | "webp";

/** تشخیص نوع از «magic bytes» (به Content-Type و پسوند فایل اعتماد نمی‌شود) */
export function detectImageType(buf: Buffer): ImageKind | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "webp";
  return null;
}

export class ImageError extends Error {
  constructor(
    readonly code: "TOO_LARGE" | "EMPTY" | "UNSUPPORTED" | "CORRUPT",
    message: string,
  ) {
    super(message);
    this.name = "ImageError";
  }
}

export interface SanitizedImage {
  bytes: Buffer;
  mime: "image/jpeg";
  width: number;
  height: number;
  sha256: string;
}

interface SharpLike {
  (input: Buffer, opts?: Record<string, unknown>): {
    rotate(): unknown;
  };
}

/**
 * تصویر را اعتبارسنجی و «بازرمزگذاری» می‌کند: همیشه JPEG جدید، اعمال جهت EXIF و حذف تمام متادیتا
 * (GPS، دوربین، …)، کاهش ابعاد. محتوای غیرتصویری/خراب رد می‌شود.
 */
export async function sanitizeImage(input: Buffer, sharpImpl?: unknown): Promise<SanitizedImage> {
  if (input.length === 0) throw new ImageError("EMPTY", "فایل خالی است");
  if (input.length > MAX_UPLOAD_BYTES) throw new ImageError("TOO_LARGE", "حجم فایل بیش از ۴ مگابایت است");
  if (!detectImageType(input)) throw new ImageError("UNSUPPORTED", "فقط تصویر JPEG، PNG یا WebP پذیرفته می‌شود");

  const sharp = (sharpImpl ?? (await import("sharp")).default) as (b: Buffer, o?: Record<string, unknown>) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    const { data, info } = await sharp(input, { limitInputPixels: 40_000_000, failOn: "error" })
      .rotate()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return { bytes: data as Buffer, mime: "image/jpeg", width: info.width as number, height: info.height as number, sha256: sha256Hex(data as Buffer) };
  } catch {
    throw new ImageError("CORRUPT", "تصویر خراب یا نامعتبر است");
  }
}

export type { SharpLike };
