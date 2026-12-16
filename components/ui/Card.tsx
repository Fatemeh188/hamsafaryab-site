import type { HTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export function Card({ soft, className, ...rest }: HTMLAttributes<HTMLDivElement> & { soft?: boolean }) {
  return <div className={`card${soft ? " card-soft" : ""}${className ? ` ${className}` : ""}`} {...rest} />;
}

export function CardTitle({ icon, children }: { icon?: IconName; children: ReactNode }) {
  return (
    <h3 className="card-title">
      {icon ? <Icon name={icon} /> : null}
      {children}
    </h3>
  );
}

type Tone = "info" | "success" | "warning" | "danger" | "neutral";
const TONE_ICON: Record<Tone, IconName> = { info: "info", success: "check", warning: "alert", danger: "alert", neutral: "info" };

/** نشان وضعیت: همیشه آیکون + متن دارد تا وضعیت فقط با رنگ منتقل نشود */
export function Badge({ tone = "info", children, icon }: { tone?: Tone; children: ReactNode; icon?: IconName | false }) {
  const cls = tone === "info" ? "badge" : `badge badge-${tone}`;
  return (
    <span className={cls}>
      {icon === false ? null : <Icon name={icon ?? TONE_ICON[tone]} />}
      {children}
    </span>
  );
}

export function Alert({ tone = "info", children }: { tone?: Exclude<Tone, "neutral">; children: ReactNode }) {
  const cls = tone === "info" ? "alert" : `alert alert-${tone}`;
  return (
    <div className={cls} role={tone === "danger" || tone === "warning" ? "alert" : "status"}>
      <Icon name={TONE_ICON[tone]} />
      <div>{children}</div>
    </div>
  );
}

export function Stat({ value, label, icon }: { value: ReactNode; label: string; icon?: IconName }) {
  return (
    <div className="stat">
      {icon ? <Icon name={icon} /> : null}
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function Skeleton({ width, height = 16, className }: { width?: number | string; height?: number | string; className?: string }) {
  return <div className={`skeleton${className ? ` ${className}` : ""}`} style={{ inlineSize: width, blockSize: height }} aria-hidden="true" />;
}

export function EmptyState({
  icon = "info",
  title,
  children,
  action,
}: {
  icon?: IconName;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} />
      </div>
      <h3>{title}</h3>
      {children ? <p className="muted">{children}</p> : null}
      {action}
    </div>
  );
}
