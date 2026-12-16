import { getContainer } from "../../../server/container";
import { HttpError, json, readJson, requireUser, route } from "../../../server/http";
import { getMe, updateMe } from "../../../server/users/profile";

export const dynamic = "force-dynamic";

export const GET = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request);
  const me = await getMe(c, user.id);
  if (!me) throw new HttpError(401, "UNAUTHENTICATED", "ابتدا وارد حساب خود شوید");
  return json({ me });
});

export const PATCH = route(getContainer, async ({ c, request }) => {
  const user = await requireUser(c, request); // هویت فقط از نشست؛ هیچ userId از بدنه خوانده نمی‌شود
  const r = await updateMe(c, user.id, await readJson(request), { requireGender: true });
  if (r.ok) return json({ me: r.me });
  switch (r.code) {
    case "VALIDATION":
      throw new HttpError(400, "VALIDATION", "اطلاعات واردشده نامعتبر است.", { fields: r.fields });
    case "UNIVERSITY_INVALID":
      throw new HttpError(400, "VALIDATION", "دانشگاه نامعتبر است.", { fields: { universityId: "دانشگاه را انتخاب کنید" } });
    case "NATIONAL_ID_TAKEN":
      throw new HttpError(409, "NATIONAL_ID_TAKEN", "این کد ملی قبلاً برای حساب دیگری ثبت شده است.", { fields: { nationalId: "این کد ملی قبلاً ثبت شده است" } });
    case "STUDENT_NUMBER_TAKEN":
      throw new HttpError(409, "STUDENT_NUMBER_TAKEN", "این شماره دانشجویی قبلاً برای این دانشگاه ثبت شده است.", { fields: { studentNumber: "این شماره دانشجویی قبلاً ثبت شده است" } });
    case "PENDING_LOCKED":
      throw new HttpError(409, "PENDING_LOCKED", "تا پایان بررسی مدارک نمی‌توانید اطلاعات دانشجویی را تغییر دهید.");
  }
});
