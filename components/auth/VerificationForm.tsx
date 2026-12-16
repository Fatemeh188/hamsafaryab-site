"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge } from "../ui/Card";
import { Button } from "../ui/Button";
import { api, type ApiError } from "./api";

type State = "not_submitted" | "pending" | "approved" | "rejected" | "needs_correction";

const MAX_BYTES = 3.5 * 1024 * 1024;

/** کاهش حجم سمت کاربر (بوم) تا زیر سقف ۴٫۵MB بدنه‌ی Vercel بماند؛ سرور دوباره آن را بازرمزگذاری و EXIF را حذف می‌کند */
async function compress(file: File): Promise<File> {
  if (file.size <= MAX_BYTES && file.type === "image/jpeg") return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  return blob ? new File([blob], "card.jpg", { type: "image/jpeg" }) : file;
}

export function VerificationForm({ state, reason, next }: { state: State; reason: string | null; next: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (state === "approved") {
    return (
      <Card>
        <Badge tone="success">تأیید شده</Badge>
        <p>حساب دانشجویی شما تأیید شده است.</p>
        <a className="btn" href={next}>ادامه</a>
      </Card>
    );
  }
  if (state === "pending") {
    return (
      <Card>
        <Badge tone="info">در حال بررسی</Badge>
        <p className="muted">مدارک شما دریافت شد و در صف بررسی است. نتیجه در همین صفحه نمایش داده می‌شود.</p>
        <a className="btn btn-secondary" href={next}>ادامه به سایت</a>
      </Card>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("card", await compress(file));
      await api("/api/verification", { method: "POST", body: fd });
      router.refresh();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h1 style={{ fontSize: "1.6rem" }}>تأیید دانشجو بودن</h1>
      {state === "rejected" || state === "needs_correction" ? (
        <Alert tone="warning">{state === "rejected" ? "مدارک تأیید نشد." : "مدارک نیاز به اصلاح دارد."}{reason ? ` دلیل: ${reason}` : ""}</Alert>
      ) : null}
      <p className="muted">عکس واضح کارت دانشجویی (یا گواهی اشتغال به تحصیل) را بارگذاری کنید. تصویر فقط برای بررسی توسط تیم همسفریاب استفاده و پس از بررسی حذف می‌شود.</p>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <form onSubmit={submit} className="stack" style={{ inlineSize: "100%" }}>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <Button variant="secondary" block onClick={() => input.current?.click()}>
          {file ? `انتخاب‌شده: ${file.name}` : "انتخاب عکس کارت"}
        </Button>
        <Button type="submit" block loading={busy} disabled={!file}>
          ارسال برای بررسی
        </Button>
      </form>
    </Card>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="page-center">
      <div className="card page-card">{children}</div>
    </div>
  );
}
