import Link from "next/link";
import { GroupCardView } from "../../components/groups/GroupCardView";
import { Alert } from "../../components/ui/Card";
import { Icon } from "../../components/ui/Icon";
import { getContainer } from "../../server/container";
import { getCurrentAuth } from "../../server/current-user";
import { listMyGroups, listOpenGroups } from "../../server/groups/service";
import { GROUP_DISCLAIMER } from "../../components/groups/labels";
import { PageBanner } from "../../components/layout/PageBanner";

export const metadata = { title: "گروه تاکسی", description: "هم‌گروه شوید و هزینه‌ی تاکسی اینترنتی را بین دانشجوها تقسیم کنید." };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ origin?: string; dest?: string }> }) {
  const q = await searchParams;
  const user = await getCurrentAuth();
  const c = await getContainer();
  let open, mine;
  try {
    [open, mine] = await Promise.all([listOpenGroups(c, user, { origin: typeof q.origin === "string" ? q.origin : undefined, dest: typeof q.dest === "string" ? q.dest : undefined }), user ? listMyGroups(c, user.id) : Promise.resolve([])]);
  } catch {
    return <div className="page-wide"><Alert tone="danger">بارگذاری گروه‌ها ممکن نشد. دوباره تلاش کنید.</Alert></div>;
  }
  const mineIds = new Set(mine.map((g) => g.id));
  const others = open.filter((g) => !mineIds.has(g.id));
  return (
    <div className="page-wide">
      <PageBanner title="گروه تاکسی" subtitle="هم‌مسیرها را پیدا کنید و هزینه‌ی تاکسی را با هم تقسیم کنید." art="chat">
        <Link href={user ? "/groups/new" : `/auth?next=${encodeURIComponent("/groups/new")}`} className="btn btn-accent"><Icon name="plus" />ساخت گروه</Link>
      </PageBanner>
      <Alert tone="info">{GROUP_DISCLAIMER}</Alert>
      <form method="get" className="row" role="search">
        <div className="control"><input name="origin" placeholder="مبدأ" defaultValue={q.origin ?? ""} aria-label="مبدأ" /></div>
        <div className="control"><input name="dest" placeholder="مقصد" defaultValue={q.dest ?? ""} aria-label="مقصد" /></div>
        <button className="btn btn-secondary" type="submit"><Icon name="search" />جستجو</button>
      </form>
      {mine.length > 0 ? (
        <section className="stack" aria-label="گروه‌های من">
          <h2 style={{ fontSize: "1.3rem" }}>گروه‌های من</h2>
          {mine.map((g) => <GroupCardView key={g.id} g={g} />)}
        </section>
      ) : null}
      <section className="stack" aria-label="گروه‌های باز">
        <h2 style={{ fontSize: "1.3rem" }}>گروه‌های باز</h2>
        {others.length === 0 ? <p className="muted">گروه بازی پیدا نشد. اولین گروه را بسازید.</p> : others.map((g) => <GroupCardView key={g.id} g={g} />)}
      </section>
    </div>
  );
}
