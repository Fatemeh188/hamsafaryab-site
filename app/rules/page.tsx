import { InfoPage } from "../../components/info/InfoPage";
import { RULES } from "../../lib/content/info";

export const metadata = { title: RULES.title, description: RULES.description };

export default function Page() {
  return <InfoPage doc={RULES} />;
}
