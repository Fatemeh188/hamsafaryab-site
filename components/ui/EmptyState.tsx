import type { ReactNode } from "react";
import { ChatArt, RequestArt, SearchArt, TravelArt } from "../illustrations/StepArt";

export type EmptyArt = "chat" | "request" | "search" | "travel";
const ARTS = { chat: ChatArt, request: RequestArt, search: SearchArt, travel: TravelArt } as const;

/** حالت خالی تصویری: تصویرسازی تزئینی + عنوان + توضیح + اقدام‌ها (همان متن‌های قبلی، فقط شکل بهتر) */
export function EmptyState({ art = "travel", title, text, children }: { art?: EmptyArt; title: string; text?: string; children?: ReactNode }) {
  const Art = ARTS[art];
  return (
    <div className="empty card empty-state" role="status">
      <div className="empty-state-art" aria-hidden="true">
        <Art />
      </div>
      <h2>{title}</h2>
      {text ? <p className="muted">{text}</p> : null}
      {children ? <div className="row empty-actions">{children}</div> : null}
    </div>
  );
}
