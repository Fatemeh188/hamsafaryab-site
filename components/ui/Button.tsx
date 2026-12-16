import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "soft" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

interface Common {
  variant?: Variant;
  size?: Size;
  block?: boolean;
  pill?: boolean;
  loading?: boolean;
  children: ReactNode;
}

function classes({ variant = "primary", size = "md", block, pill }: Common, extra?: string): string {
  return [
    "btn",
    variant !== "primary" ? `btn-${variant}` : "",
    size !== "md" ? `btn-${size}` : "",
    block ? "btn-block" : "",
    pill ? "btn-pill" : "",
    extra ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

export type ButtonProps = Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">;

/** دکمه. در حالت `loading` غیرفعال می‌شود و برای صفحه‌خوان «در حال انجام» اعلام می‌شود. */
export function Button({ variant, size, block, pill, loading, children, className, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={classes({ variant, size, block, pill, children }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : null}
      {children}
      {loading ? <span className="sr-only">در حال انجام…</span> : null}
    </button>
  );
}

export type LinkButtonProps = Common & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "children">;

/** لینک با ظاهر دکمه (برای ناوبری؛ نه اقدام) */
export function LinkButton({ variant, size, block, pill, children, className, ...rest }: LinkButtonProps) {
  return (
    <a className={classes({ variant, size, block, pill, children }, className)} {...rest}>
      {children}
    </a>
  );
}
