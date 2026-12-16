import { HttpError } from "../http";

/** نگاشت کدهای خطای سرویس گروه به HttpError (پیام فارسی امن) */
export function groupError(r: { code: string; fields?: Record<string, string> }): HttpError {
  switch (r.code) {
    case "VALIDATION":
      return new HttpError(400, "VALIDATION", "اطلاعات نامعتبر است.", { fields: r.fields });
    case "NOT_VERIFIED":
      return new HttpError(403, "NOT_VERIFIED", "برای این کار باید دانشجو بودن شما تأیید شده باشد.");
    case "ACCOUNT_INACTIVE":
      return new HttpError(403, "ACCOUNT_INACTIVE", "حساب شما فعال نیست.");
    case "RATE_LIMITED":
      return new HttpError(429, "RATE_LIMITED", "تعداد درخواست‌های شما از حد مجاز گذشته است.");
    case "TOO_MANY_GROUPS":
      return new HttpError(409, "TOO_MANY_GROUPS", "حداکثر ۳ گروه باز می‌توانید داشته باشید.");
    case "TOO_MANY":
      return new HttpError(409, "TOO_MANY_MEMBERSHIPS", "حداکثر ۵ عضویت فعال می‌توانید داشته باشید.");
    case "ALREADY":
      return new HttpError(409, "ALREADY_MEMBER", "قبلاً درخواست داده‌اید یا عضو هستید.");
    case "OWN_GROUP":
      return new HttpError(409, "OWN_GROUP", "شما سازنده‌ی این گروه هستید.");
    case "GROUP_FULL":
      return new HttpError(409, "GROUP_FULL", "ظرفیت گروه تکمیل است.");
    case "GROUP_CLOSED":
      return new HttpError(409, "GROUP_CLOSED", "این گروه دیگر باز نیست.");
    case "NOT_REQUESTED":
      return new HttpError(409, "NOT_REQUESTED", "این درخواست در انتظار نیست.");
    case "CREATOR_CANNOT_LEAVE":
      return new HttpError(409, "CREATOR_CANNOT_LEAVE", "سازنده نمی‌تواند گروه را ترک کند؛ گروه را لغو کنید.");
    case "INVALID_TRANSITION":
      return new HttpError(409, "INVALID_TRANSITION", "این تغییر وضعیت مجاز نیست.");
    case "NOT_ENOUGH_MEMBERS":
      return new HttpError(409, "NOT_ENOUGH_MEMBERS", "برای آماده‌شدن، حداقل ۲ عضو تأییدشده لازم است.");
    default:
      return new HttpError(404, "NOT_FOUND", "گروه پیدا نشد.");
  }
}
