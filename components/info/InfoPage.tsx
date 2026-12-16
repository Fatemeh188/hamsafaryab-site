import type { ReactNode } from "react";
import { INFO_UPDATED, type InfoDoc } from "../../lib/content/info";

/** قالب مشترک صفحات اطلاعاتی: عنوان، مقدمه، فهرست پیوندها، بخش‌ها. کاملاً سروری و بدون JS. */
export function InfoPage({ doc, children }: { doc: Pick<InfoDoc, "title" | "intro" | "sections">; children?: ReactNode }) {
  return (
    <article className="info-page">
      <header className="stack" style={{ gap: 8 }}>
        <h1>{doc.title}</h1>
        <p className="muted">{doc.intro}</p>
        <p className="muted" style={{ fontSize: "0.85rem" }}>آخرین بازبینی: {INFO_UPDATED}</p>
      </header>
      {doc.sections.length > 3 ? (
        <nav className="card info-toc" aria-label="فهرست بخش‌ها">
          <ul>
            {doc.sections.map((s) => (
              <li key={s.id}><a href={`#${s.id}`}>{s.heading}</a></li>
            ))}
          </ul>
        </nav>
      ) : null}
      {doc.sections.map((s) => (
        <section key={s.id} id={s.id} className="info-section" aria-labelledby={`${s.id}-h`}>
          <h2 id={`${s.id}-h`}>{s.heading}</h2>
          {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
          {s.items ? <ul>{s.items.map((i) => <li key={i}>{i}</li>)}</ul> : null}
        </section>
      ))}
      {children}
    </article>
  );
}
