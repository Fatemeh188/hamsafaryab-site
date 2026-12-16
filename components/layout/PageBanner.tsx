import type { ReactNode } from "react";
import { ChatArt, RequestArt, SearchArt, TravelArt } from "../illustrations/StepArt";

export type BannerArt = "search" | "request" | "chat" | "travel";
const ARTS = { search: SearchArt, request: RequestArt, chat: ChatArt, travel: TravelArt } as const;

/** سربرگ تصویری صفحه‌های داخلی: عنوان، توضیح کوتاه، تصویرسازی تزئینی (فقط دسکتاپ/تبلت) و اقدام‌ها */
export function PageBanner({ title, subtitle, art = "travel", children }: { title: string; subtitle?: string; art?: BannerArt; children?: ReactNode }) {
  const Art = ARTS[art];
  return (
    <header className="page-banner">
      <div className="page-banner-text">
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
        {children ? <div className="row page-banner-actions">{children}</div> : null}
      </div>
      <div className="page-banner-art" aria-hidden="true">
        <Art />
      </div>
    </header>
  );
}
