import { getContainer } from "../../../server/container";
import { HttpError, json, requireUser, route } from "../../../server/http";
import { MAX_UPLOAD_BYTES } from "../../../server/images/sanitize";
import { VERIFICATION_POLICY, submitVerification } from "../../../server/users/verification";
import { getMe } from "../../../server/users/profile";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** وضعیت احراز کاربر جاری (بدون هیچ کلید/آدرس فایل) */
export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const me = await getMe(c, user.id);
  return json({ verification: me?.verification ?? { state: "not_submitted", reason: null, submittedAt: null } });
});

/** ارسال عکس کارت دانشجویی (multipart: فیلد card، حداکثر ۲ فایل) */
export const POST = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const ct = request.headers.get("content-type") ?? "";
  if (!ct.toLowerCase().startsWith("multipart/form-data")) throw new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "نوع محتوا باید multipart باشد");
  // سقف بدنه‌ی توابع Vercel حدود ۴٫۵MB است؛ پیش از خواندن رد می‌کنیم
  if (Number(request.headers.get("content-length") ?? "0") > MAX_UPLOAD_BYTES + 512 * 1024) {
    throw new HttpError(413, "PAYLOAD_TOO_LARGE", "حجم فایل بیش از حد مجاز است");
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new HttpError(400, "INVALID_FORM", "قالب فرم نامعتبر است");
  }
  const files = form.getAll("card").filter((f): f is File => typeof f !== "string");
  if (files.length === 0) throw new HttpError(400, "NO_FILES", "عکس کارت دانشجویی را انتخاب کنید");
  if (files.length > VERIFICATION_POLICY.maxFiles) throw new HttpError(400, "TOO_MANY_FILES", "حداکثر ۲ تصویر مجاز است");
  for (const f of files) if (f.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "FILE_TOO_LARGE", "حجم هر تصویر باید کمتر از ۴ مگابایت باشد");

  const buffers = await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())));
  const r = await submitVerification(c, user.id, buffers);
  if (r.ok) return json({ ok: true, state: "pending" }, { status: 201 });
  switch (r.code) {
    case "IMAGE_INVALID":
      throw new HttpError(400, "IMAGE_INVALID", r.message);
    case "PROFILE_REQUIRED":
      throw new HttpError(409, "PROFILE_REQUIRED", "ابتدا اطلاعات دانشجویی خود را تکمیل کنید.");
    case "ALREADY_VERIFIED":
      throw new HttpError(409, "ALREADY_VERIFIED", "حساب شما قبلاً تأیید شده است.");
    case "ALREADY_PENDING":
      throw new HttpError(409, "ALREADY_PENDING", "مدارک شما در حال بررسی است.");
    case "RATE_LIMITED":
      throw new HttpError(429, "RATE_LIMITED", "تعداد ارسال‌ها زیاد است. فردا دوباره تلاش کنید.");
    case "NO_FILES":
    case "TOO_MANY_FILES":
      throw new HttpError(400, r.code, "تعداد تصاویر نامعتبر است");
  }
});
