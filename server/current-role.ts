import { cookies } from "next/headers";
import { ROLE_COOKIE, parseRole, type Role } from "../lib/ui/role";

/** نقش فعال رابط از کوکی ساده؛ پیش‌فرض مسافر */
export async function getCurrentRole(): Promise<Role> {
  try {
    return parseRole((await cookies()).get(ROLE_COOKIE)?.value);
  } catch {
    return "passenger";
  }
}
