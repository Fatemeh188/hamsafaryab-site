import { decryptField, encryptField, hmacHex } from "../crypto";
import { isUuid, validateDisplayName, validateFieldOfStudy, validateGender, validateNationalId, validateStudentNumber } from "../../lib/validation";
import type { Container } from "../auth/context";
import { NationalIdTakenError, StudentNumberTakenError, type VerificationState } from "../auth/ports";

export interface MeView {
  id: string;
  displayName: string | null;
  role: "student" | "moderator" | "admin";
  onboardingComplete: boolean;
  profile: { universityId: string; universityName: string | null; fieldOfStudy: string; studentNumberMasked: string; gender: "female" | "male" | null; nationalIdMasked: string | null } | null;
  verification: { state: VerificationState; reason: string | null; submittedAt: string | null };
}

const mask = (n: string): string => "•".repeat(Math.max(0, n.length - 3)) + n.slice(-3);

/** نمای امن کاربر جاری. هرگز phone، hash یا کلید ذخیره‌سازی را برنمی‌گرداند. */
export async function getMe(c: Container, userId: string): Promise<MeView | null> {
  const user = await c.store.findUserById(userId);
  if (!user) return null;
  const profile = await c.store.getProfile(userId);
  const uni = profile ? await c.store.getUniversity(profile.universityId) : null;
  const sub = await c.store.getLatestSubmission(userId);
  const state: VerificationState = profile?.verificationState ?? "not_submitted";
  return {
    id: user.id,
    displayName: user.displayName,
    role: user.role,
    onboardingComplete: !!user.displayName && !!profile && !!profile.gender, // جنسیت اجباری است
    profile: profile
      ? {
          universityId: profile.universityId,
          universityName: uni?.nameFa ?? null,
          fieldOfStudy: profile.fieldOfStudy,
          studentNumberMasked: mask(decryptField(profile.studentNumberEnc, c.secrets.fieldKey)),
          gender: profile.gender ?? null,
          nationalIdMasked: profile.nationalIdEnc ? mask(decryptField(profile.nationalIdEnc, c.secrets.fieldKey)) : null,
        }
      : null,
    verification: {
      state,
      reason: state === "rejected" || state === "needs_correction" ? (sub?.decisionReason ?? null) : null,
      submittedAt: sub ? sub.submittedAt.toISOString() : null,
    },
  };
}

export type UpdateMeResult =
  | { ok: true; me: MeView }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> }
  | { ok: false; code: "STUDENT_NUMBER_TAKEN" | "NATIONAL_ID_TAKEN" | "PENDING_LOCKED" | "UNIVERSITY_INVALID" };

/**
 * تکمیل/ویرایش پروفایل. فقط ۶ فیلد مجاز خوانده می‌شود (نام، دانشگاه، رشته، شماره‌ی دانشجویی، و اختیاری: کد ملی و جنسیت) (ضد mass-assignment، T6)؛ userId همیشه از نشست می‌آید.
 */
export async function updateMe(c: Container, userId: string, input: unknown, opts: { requireGender?: boolean } = {}): Promise<UpdateMeResult> {
  const body = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};

  const name = validateDisplayName(body.displayName);
  if (!name.ok) fields.displayName = name.error;
  const field = validateFieldOfStudy(body.fieldOfStudy);
  if (!field.ok) fields.fieldOfStudy = field.error;
  const existing = await c.store.getProfile(userId);
  // فیلدهای پنهان‌شده (••••095) دست‌نخورده ⇒ مقدار قبلی حفظ می‌شود؛ کاربر لازم نیست دوباره بنویسد
  const keptSn = existing && typeof body.studentNumber === "string" && body.studentNumber.trim() === mask(decryptField(existing.studentNumberEnc, c.secrets.fieldKey)) ? decryptField(existing.studentNumberEnc, c.secrets.fieldKey) : null;
  const keptNid = existing?.nationalIdEnc && typeof body.nationalId === "string" && body.nationalId.trim() === mask(decryptField(existing.nationalIdEnc, c.secrets.fieldKey)) ? decryptField(existing.nationalIdEnc, c.secrets.fieldKey) : null;
  const sn = validateStudentNumber(keptSn ?? body.studentNumber);
  if (!sn.ok) fields.studentNumber = sn.error;
  if (!isUuid(body.universityId)) fields.universityId = "دانشگاه را انتخاب کنید";
  // کد ملی و جنسیت اختیاری‌اند (حساب‌های قبلی ندارند)؛ نبودن کلید ⇒ مقدار قبلی حفظ می‌شود
  const nid = keptNid ? null : body.nationalId === undefined || body.nationalId === null || body.nationalId === "" ? null : validateNationalId(body.nationalId);
  if (nid && !nid.ok) fields.nationalId = nid.error;
  const gender = body.gender === undefined ? undefined : validateGender(body.gender);
  if (gender && !gender.ok) fields.gender = gender.error;
  if (opts.requireGender) {
    const effective = gender === undefined ? (existing?.gender ?? null) : gender.ok ? gender.value : null;
    if (!effective) fields.gender = "جنسیت را انتخاب کنید";
  }
  if (Object.keys(fields).length > 0 || !name.ok || !field.ok || !sn.ok || !isUuid(body.universityId)) return { ok: false, code: "VALIDATION", fields };

  const uni = await c.store.getUniversity(body.universityId);
  if (!uni || !uni.isActive) return { ok: false, code: "UNIVERSITY_INVALID" };

  const hash = hmacHex(c.secrets.studentNumberIndexKey, `${uni.id}:${sn.value}`);
  const changed = !!existing && (existing.universityId !== uni.id || existing.studentNumberHash !== hash);
  if (existing && changed && existing.verificationState === "pending") return { ok: false, code: "PENDING_LOCKED" };

  // تغییر دانشگاه/شماره پس از تأیید ⇒ احراز دوباره لازم است
  const nextState: VerificationState = existing ? (changed && existing.verificationState !== "not_submitted" ? "not_submitted" : existing.verificationState) : "not_submitted";

  try {
    await c.store.upsertProfile({
      userId,
      universityId: uni.id,
      fieldOfStudy: field.value,
      studentNumberEnc: existing && !changed ? existing.studentNumberEnc : encryptField(sn.value, c.secrets.fieldKey),
      studentNumberHash: hash,
      verificationState: nextState,
      verifiedAt: nextState === "approved" ? (existing?.verifiedAt ?? null) : null,
      gender: gender === undefined ? (existing?.gender ?? null) : gender.ok ? gender.value : null,
      nationalIdEnc: nid && nid.ok ? encryptField(nid.value, c.secrets.fieldKey) : (existing?.nationalIdEnc ?? null),
      nationalIdHash: nid && nid.ok ? hmacHex(c.secrets.studentNumberIndexKey, `nid:${nid.value}`) : (existing?.nationalIdHash ?? null),
    });
  } catch (e) {
    if (e instanceof StudentNumberTakenError) return { ok: false, code: "STUDENT_NUMBER_TAKEN" };
    if (e instanceof NationalIdTakenError) return { ok: false, code: "NATIONAL_ID_TAKEN" };
    throw e;
  }
  await c.store.setUserDisplayName(userId, name.value);
  const me = await getMe(c, userId);
  if (!me) throw new Error("کاربر یافت نشد");
  return { ok: true, me };
}
