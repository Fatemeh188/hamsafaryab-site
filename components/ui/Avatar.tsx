/**
 * آواتار تصویرسازی‌شده (بدون عکس واقعی، بدون آپلود، بدون درخواست بیرونی).
 * رنگ فقط از روی «بذر» (نام/شناسه) تعیین می‌شود تا برای هر کاربر ثابت بماند؛ حرف اول نام در آن نوشته می‌شود.
 * تزئینی است؛ نام کاربر همیشه کنارش به‌صورت متن آمده، پس از صفحه‌خوان پنهان است.
 */
import { avatarInitial, avatarTone } from "../../lib/ui/avatar";

export type AvatarSize = "sm" | "md" | "lg";

export function Avatar({ name, seed, size = "md" }: { name: string; seed?: string; size?: AvatarSize }) {
  return (
    <span className={`avatar avatar-${size}`} data-tone={avatarTone(seed ?? name)} aria-hidden="true">
      {avatarInitial(name)}
    </span>
  );
}
