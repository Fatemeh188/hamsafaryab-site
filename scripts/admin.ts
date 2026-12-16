/**
 * ابزار مدیریت (CLI) — تا ساخته‌شدن پنل ادمین در فاز بعد، بررسی مدارک از اینجا انجام می‌شود.
 *   npm run admin -- create-admin 09121234567
 *   npm run admin -- verifications
 *   npm run admin -- verification-url <documentId>
 *   npm run admin -- decide <submissionId> approve|reject|needs_correction [دلیل]
 * هر عمل با هویت «ادمین» در لاگ ممیزی ثبت می‌شود. خروجی‌ها شامل شماره موبایل/شماره دانشجویی نیست.
 */
import { getContainer } from "../server/container";
import { phoneHashOf } from "../server/auth/otp";
import { encryptField } from "../server/crypto";
import { normalizeIranMobile } from "../lib/i18n/phone";
import { uuidv7 } from "../server/lib/uuid7";
import { decideVerification, getDocumentUrlForReviewer, type Decision } from "../server/users/verification";

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const c = await getContainer();

  const reviewerPhone = process.env.ADMIN_PHONE;
  const needReviewer = async () => {
    const n = reviewerPhone ? normalizeIranMobile(reviewerPhone) : null;
    if (!n) throw new Error("متغیر ADMIN_PHONE (موبایل ادمین) را تنظیم کنید");
    const u = await c.store.findUserByPhoneHash(phoneHashOf(c, n));
    if (!u || u.role !== "admin") throw new Error("ADMIN_PHONE متعلق به یک ادمین نیست");
    return u;
  };

  switch (cmd) {
    case "create-admin": {
      const n = args[0] ? normalizeIranMobile(args[0]) : null;
      if (!n) throw new Error("شماره موبایل معتبر نیست");
      const hash = phoneHashOf(c, n);
      let u = await c.store.findUserByPhoneHash(hash);
      if (!u) u = await c.store.createUser({ id: uuidv7(), phoneHash: hash, phoneEnc: encryptField(n, c.secrets.fieldKey), role: "admin", status: "active", displayName: null, suspendedUntil: null });
      await c.store.setUserRole(u.id, "admin");
      console.log("ادمین آماده است. با همین شماره از صفحه‌ی ورود وارد شوید.");
      break;
    }
    case "verifications": {
      const list = await c.store.listPendingSubmissions(50);
      if (list.length === 0) console.log("درخواست در انتظاری وجود ندارد.");
      for (const s of list) {
        const docs = await c.store.getDocumentsForSubmission(s.id);
        console.log(`submission=${s.id} user=${s.userId} at=${s.submittedAt.toISOString()} documents=${docs.map((d) => d.id).join(",")}`);
      }
      break;
    }
    case "verification-url": {
      const r = await getDocumentUrlForReviewer(c, await needReviewer(), args[0] ?? "");
      if (!r.ok) throw new Error("سند یافت نشد یا مجاز نیستید");
      console.log(r.url, "\n(۶۰ ثانیه معتبر است؛ صدور در لاگ ممیزی ثبت شد)");
      break;
    }
    case "decide": {
      const decision = args[1] as Decision;
      if (!["approve", "reject", "needs_correction"].includes(decision)) throw new Error("تصمیم باید approve | reject | needs_correction باشد");
      const r = await decideVerification(c, await needReviewer(), args[0] ?? "", decision, args.slice(2).join(" "));
      console.log(r.ok ? "ثبت شد." : `ناموفق: ${r.code}`);
      break;
    }
    default:
      console.log("دستورها: create-admin <phone> | verifications | verification-url <docId> | decide <submissionId> <decision> [reason]");
  }
  process.exit(0);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
