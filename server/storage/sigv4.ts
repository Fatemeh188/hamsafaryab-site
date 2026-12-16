import { createHash, createHmac } from "node:crypto";

/** AWS Signature V4 — URL امضاشده (query-string auth) برای S3 و سازگارها (R2، MinIO). بدون وابستگی. */

const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");
const hmac = (key: Buffer | string, data: string): Buffer => createHmac("sha256", key).update(data).digest();

/** RFC 3986 URI-encode مطابق قواعد AWS */
export function awsUriEncode(s: string, encodeSlash = true): string {
  let out = "";
  for (const byte of Buffer.from(s, "utf8")) {
    const ch = String.fromCharCode(byte);
    if (/[A-Za-z0-9\-._~]/.test(ch)) out += ch;
    else if (ch === "/" && !encodeSlash) out += "/";
    else out += "%" + byte.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}

export interface PresignParams {
  method: "GET" | "PUT" | "DELETE";
  /** مثلاً examplebucket.s3.amazonaws.com یا s3.example:9000 */
  host: string;
  /** مسیر شیء با / ابتدایی، بدون encode (مثلاً /bucket/key یا /key) */
  path: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  expiresSec: number;
  /** زمان امضا (برای تست قابل تزریق) */
  now?: Date;
  service?: string;
}

export function presignUrl(p: PresignParams): string {
  const now = p.now ?? new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ""); // 20130524T000000Z
  const dateStamp = amzDate.slice(0, 8);
  const service = p.service ?? "s3";
  const scope = `${dateStamp}/${p.region}/${service}/aws4_request`;

  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${p.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(p.expiresSec),
    "X-Amz-SignedHeaders": "host",
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${awsUriEncode(k)}=${awsUriEncode(query[k] as string)}`)
    .join("&");
  const canonicalPath = awsUriEncode(p.path, false);
  const canonicalRequest = [p.method, canonicalPath, canonicalQuery, `host:${p.host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");

  const kDate = hmac("AWS4" + p.secretAccessKey, dateStamp);
  const kRegion = hmac(kDate, p.region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return `https://${p.host}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
