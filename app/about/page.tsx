import Link from "next/link";
import { InfoPage } from "../../components/info/InfoPage";
import { ABOUT } from "../../lib/content/info";

export const metadata = { title: ABOUT.title, description: ABOUT.description };

export default function Page() {
  return (
    <InfoPage doc={ABOUT}>
      <div className="row">
        <Link href="/search" className="btn">جستجوی سفر</Link>
        <Link href="/rules" className="btn btn-secondary">قوانین</Link>
      </div>
    </InfoPage>
  );
}
