"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { api, type ApiError } from "../auth/api";
import type { MessageView } from "../../server/chat/service";

interface Props {
  cid: string;
  title: string;
  open: boolean;
  members: string[];
  messages: MessageView[];
  hasMore: boolean;
  backHref?: string;
  detailHref: string;
}

interface Page { messages: MessageView[]; lastSeq: number; open: boolean; hasMore: boolean }

const POLL_MS = 8000;

/** گفتگو: دریافت با polling هر ۸ ثانیه (فقط وقتی تب دیده می‌شود) + ETag؛ ارسال با POST. متن همیشه به‌صورت متن ساده رندر می‌شود. */
export function ChatView(p: Props) {
  const [msgs, setMsgs] = useState<MessageView[]>(p.messages);
  const [open, setOpen] = useState(p.open);
  const [hasMore, setHasMore] = useState(p.hasMore);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lastSeq = useRef(p.messages.reduce((m, x) => Math.max(m, x.seq), 0));
  const etag = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const merge = useCallback((incoming: MessageView[]) => {
    if (incoming.length === 0) return;
    setMsgs((cur) => {
      const seen = new Set(cur.map((m) => m.seq));
      const add = incoming.filter((m) => !seen.has(m.seq));
      return add.length ? [...cur, ...add].sort((a, b) => a.seq - b.seq) : cur;
    });
    lastSeq.current = Math.max(lastSeq.current, ...incoming.map((m) => m.seq));
  }, []);

  const markRead = useCallback(() => {
    if (lastSeq.current > 0) void api(`/api/conversations/${p.cid}/read`, { method: "POST", json: { upToSeq: lastSeq.current } }).catch(() => null);
  }, [p.cid]);

  useEffect(() => { markRead(); }, [markRead]);

  useEffect(() => {
    let stopped = false;
    async function poll() {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/conversations/${p.cid}/messages?after=${lastSeq.current}`, { credentials: "same-origin", headers: etag.current ? { "if-none-match": etag.current } : {} });
        if (res.status === 304 || !res.ok) return;
        etag.current = res.headers.get("etag");
        const d = (await res.json()) as Page;
        setOpen(d.open);
        if (d.messages.length) { merge(d.messages); markRead(); }
      } catch { /* شبکه: دور بعد دوباره */ }
    }
    const t = setInterval(poll, POLL_MS);
    const vis = () => void poll();
    document.addEventListener("visibilitychange", vis);
    return () => { stopped = true; clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [p.cid, merge, markRead]);

  useEffect(() => { if (stick.current) endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  async function older() {
    const first = msgs[0]?.seq;
    if (!first) return;
    stick.current = false;
    try {
      const d = await api<Page>(`/api/conversations/${p.cid}/messages?before=${first}`);
      merge(d.messages);
      setHasMore(d.hasMore);
    } catch (e) { setError((e as ApiError).message); }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    try {
      const d = await api<{ message: MessageView }>(`/api/conversations/${p.cid}/messages`, { method: "POST", json: { body } });
      stick.current = true;
      merge([d.message]);
      setText("");
    } catch (err) {
      const a = err as ApiError;
      setError(a.fields?.body ?? a.message);
      if (a.code === "CHAT_CLOSED") setOpen(false);
    } finally { setBusy(false); }
  }

  return (
    <div className="page-wide chat">
      <div className="list-card">
        <div className="stack" style={{ gap: 2 }}>
          <h1 style={{ fontSize: "1.4rem" }}>{p.title}</h1>
          <span className="muted">اعضا: {p.members.join("، ")}</span>
        </div>
        <div className="row">
          <Link href={p.detailHref} className="btn btn-secondary btn-sm">مشاهده‌ی جزئیات</Link>
          <Link href="/messages" className="btn btn-ghost btn-sm">همه‌ی گفتگوها</Link>
        </div>
      </div>

      <div className="card chat-box" role="log" aria-live="polite" aria-label="پیام‌ها">
        {hasMore ? <Button variant="ghost" size="sm" onClick={older}>پیام‌های قدیمی‌تر</Button> : null}
        {msgs.length === 0 ? <p className="muted" style={{ textAlign: "center" }}>هنوز پیامی نیست. سلام کنید!</p> : null}
        {msgs.map((m) => (
          <div key={m.seq} className={`bubble ${m.mine ? "bubble-mine" : "bubble-other"}`}>
            {!m.mine ? <span className="bubble-name">{m.senderName}</span> : null}
            <span className="bubble-text">{m.body}</span>
            <span className="bubble-time">{new Date(m.createdAt).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" })}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {error ? <Alert tone="danger">{error}</Alert> : null}
      {open ? (
        <form onSubmit={send} className="chat-form">
          <label className="sr-only" htmlFor="chat-input">پیام</label>
          <div className="control" style={{ flex: 1 }}><input id="chat-input" value={text} maxLength={1000} autoComplete="off" placeholder="پیام خود را بنویسید…" onChange={(e) => setText(e.target.value)} /></div>
          <Button type="submit" loading={busy} aria-label="ارسال"><Icon name="send" /></Button>
        </form>
      ) : (
        <Alert tone="warning">این گفتگو بسته شده است و فقط می‌توانید پیام‌های قبلی را ببینید.</Alert>
      )}
      <p className="muted">برای حفظ امنیت، شماره تماس، لینک و آیدی در پیام‌ها مجاز نیست.</p>
    </div>
  );
}
