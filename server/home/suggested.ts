import type { Container } from "../auth/context";
import { suggestedRoutes } from "../../lib/geo/suggested";

export type SuggestedForUser = NonNullable<ReturnType<typeof suggestedRoutes>> & { universityName: string };

/** مسیرهای پیشنهادی برای کاربر واردشده با دانشگاه مشخص؛ در هر حالت دیگر (مهمان، بدون پروفایل، خطا) null */
export async function getSuggestedRoutes(c: Container, userId: string | null): Promise<SuggestedForUser | null> {
  if (!userId) return null;
  try {
    const profile = await c.store.getProfile(userId);
    if (!profile) return null;
    const uni = await c.store.getUniversity(profile.universityId);
    if (!uni) return null;
    const r = suggestedRoutes(uni.nameFa, uni.city);
    return r ? { ...r, universityName: uni.nameFa } : null;
  } catch {
    return null;
  }
}
