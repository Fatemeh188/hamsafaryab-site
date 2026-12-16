import { notFound } from "next/navigation";
import type { UserRecord } from "../auth/ports";
import { getCurrentAuth } from "../current-user";
import { isStaff } from "./service";

/** صفحات `/admin/**`: غیر staff (از جمله مهمان) ⇒ ۴۰۴؛ وجود پنل فاش نمی‌شود */
export async function requireStaffPage(): Promise<UserRecord> {
  const u = await getCurrentAuth();
  if (!isStaff(u)) notFound();
  return u;
}
