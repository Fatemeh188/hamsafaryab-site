import { InfoPage } from "../../components/info/InfoPage";
import { FAQ } from "../../lib/content/info";

export const metadata = { title: FAQ.title, description: FAQ.description };

/** آکاردئون بومی `<details>`؛ بدون جاوااسکریپت و با کیبورد قابل‌استفاده */
export default function Page() {
  return (
    <InfoPage doc={FAQ}>
      <div className="faq stack" style={{ gap: 10 }}>
        {FAQ.items.map((i) => (
          <details key={i.q}>
            <summary>{i.q}</summary>
            <p>{i.a}</p>
          </details>
        ))}
      </div>
    </InfoPage>
  );
}
