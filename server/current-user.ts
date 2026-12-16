import { cookies } from "next/headers";
import { cache } from "react";
import { getContainer } from "./container";
import { authenticate } from "./auth/session";
import type { UserRecord } from "./auth/ports";
import { getMe, type MeView } from "./users/profile";
import { sessionCookieName } from "./http/security";

/**
 * نشست جاری برای Server Componentها (یک بار در هر درخواست). هر خطای زیرساختی ⇒ «مهمان»
 * تا صفحات عمومی هرگز به‌خاطر خرابی پایگاه‌داده از کار نیفتند.
 */
export const getCurrentAuth = cache(async (): Promise<UserRecord | null> => {
  try {
    const c = await getContainer();
    const token = (await cookies()).get(sessionCookieName(c.env.appEnv))?.value;
    return (await authenticate(c, token))?.user ?? null;
  } catch {
    return null;
  }
});

export const getCurrentUser = cache(async (): Promise<MeView | null> => {
  try {
    const user = await getCurrentAuth();
    return user ? await getMe(await getContainer(), user.id) : null;
  } catch {
    return null;
  }
});

export const getUnreadCount = cache(async (): Promise<number> => {
  try {
    const user = await getCurrentAuth();
    return user ? await (await getContainer()).store.countUnreadNotifications(user.id) : 0;
  } catch {
    return 0;
  }
});
