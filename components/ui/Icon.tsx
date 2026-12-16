import type { SVGProps } from "react";

/**
 * مجموعه آیکون داخلی (خطی، ۲۴×۲۴). آیکون‌های جهت‌دار (`directional`) در RTL خودکار آینه می‌شوند:
 * همه‌ی آن‌ها در حالت LTR «به سمت جلو» (راست) کشیده شده‌اند.
 */
const PATHS = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  pin: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  flag: <><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  seat: <><path d="M8.5 3.5c1.4 0 2.3 1 2.2 2.4L10 12h6c1.4 0 2.5 1.1 2.5 2.5V16H9a3 3 0 0 1-3-3V6c0-1.4 1.1-2.5 2.5-2.5z" /><path d="M9 16v4.5M17 16v4.5" /></>,
  car: <><path d="M4 12.5 6.2 7a2 2 0 0 1 1.9-1.3h7.8A2 2 0 0 1 17.8 7L20 12.5" /><rect x="3" y="12" width="18" height="5.5" rx="2" /><path d="M6.5 17.5V19M17.5 17.5V19" /><path d="M7 14.8h.01M17 14.8h.01" /></>,
  user: <><circle cx="12" cy="8" r="3.8" /><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" /></>,
  users: <><circle cx="9" cy="8.5" r="3.3" /><path d="M2.8 19.5c.6-3.4 3.1-5 6.2-5s5.6 1.6 6.2 5" /><path d="M16 5.6a3.2 3.2 0 0 1 0 5.8M18 14.7c1.8.6 3 2.1 3.3 4.8" /></>,
  shield: <><path d="M12 3l7.5 3v5.5c0 4.6-3.1 8.3-7.5 9.5-4.4-1.2-7.5-4.9-7.5-9.5V6z" /><path d="m8.8 12.2 2.3 2.3 4.2-4.6" /></>,
  bell: <><path d="M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21.5h4" /></>,
  chat: <><path d="M4 5.5h16v11H11l-4.5 3.5v-3.5H4z" /></>,
  send: <><path d="M21 3 10.5 13.5" /><path d="M21 3l-6.5 18-4-7.5L3 9.5z" /></>,
  bookmark: <><path d="M6.5 3.5h11v17L12 16.5l-5.5 4z" /></>,
  star: <path d="M12 3.2l2.7 5.7 6.3.8-4.6 4.3 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.7l6.3-.8z" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  alert: <><path d="M12 3.5 21.5 20h-19z" /><path d="M12 10v4.5M12 17.2v.1" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.1" /></>,
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  "arrow-forward": <path d="M5 12h14M13 6l6 6-6 6" />,
  "chevron-forward": <path d="m9 6 6 6-6 6" />,
  "chevron-back": <path d="m15 6-6 6 6 6" />,
  home: <><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /><path d="M10 20v-5h4v5" /></>,
  wallet: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M16 12.5h2M3 9.5h15" /></>,
  filter: <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>,
  logout: <><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M16 8l4 4-4 4M20 12H9" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />,
  download: <><path d="M12 4v11M7.5 11 12 15.5 16.5 11" /><path d="M5 19.5h14" /></>,
  "wifi-off": <><path d="M3 3l18 18" /><path d="M5 10.5a11 11 0 0 1 4-2.3M19 10.5a11 11 0 0 0-3.4-2M8.5 14a6 6 0 0 1 3-1.5M15.5 14a6 6 0 0 0-1.5-1.2" /><path d="M12 18h.01" /></>,
} as const;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

const DIRECTIONAL = new Set<IconName>(["arrow-forward", "chevron-forward", "chevron-back", "send", "logout"]);
const FILLED = new Set<IconName>(["star"]);

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  /** برچسب دسترسی‌پذیری؛ اگر نباشد آیکون تزئینی است و از صفحه‌خوان پنهان می‌شود */
  label?: string;
}

export function Icon({ name, label, className, ...rest }: IconProps) {
  const filled = FILLED.has(name);
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={filled ? 1.2 : 1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`icon${className ? ` ${className}` : ""}`}
      data-dir={DIRECTIONAL.has(name) ? "" : undefined}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
