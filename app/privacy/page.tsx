import { InfoPage } from "../../components/info/InfoPage";
import { PRIVACY } from "../../lib/content/info";

export const metadata = { title: PRIVACY.title, description: PRIVACY.description };

export default function Page() {
  return <InfoPage doc={PRIVACY} />;
}
