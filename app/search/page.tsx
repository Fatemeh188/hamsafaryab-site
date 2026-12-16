import Link from "next/link";
import { RideCardView } from "../../components/rides/RideCardView";
import { PageBanner } from "../../components/layout/PageBanner";
import { SearchEmpty } from "../../components/rides/SearchEmpty";
import { SearchFilters, type SearchValues } from "../../components/rides/SearchFilters";
import { Alert } from "../../components/ui/Card";
import { toPersianDigits } from "../../lib/i18n/digits";
import { getContainer } from "../../server/container";
import { searchPublicRides } from "../../server/rides/public";

export const metadata = { title: "جستجوی سفر" };
export const dynamic = "force-dynamic";

const KEYS = ["origin", "destination", "date", "seats", "maxFare", "category", "sort", "scope", "timeFrom", "timeTo"] as const;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const sp = new URLSearchParams();
  for (const k of [...KEYS, "women", "economy", "page"]) {
    const v = raw[k];
    if (typeof v === "string" && v !== "") sp.set(k, v);
  }
  const values = { ...(Object.fromEntries(KEYS.map((k) => [k, sp.get(k) ?? ""])) as unknown as SearchValues), women: sp.get("women") === "1", economy: sp.get("economy") === "1" };

  let result: Awaited<ReturnType<typeof searchPublicRides>> | null = null;
  let failed = false;
  try {
    result = await searchPublicRides(await getContainer(), sp);
  } catch {
    failed = true;
  }

  const pageHref = (p: number) => {
    const q = new URLSearchParams(sp);
    q.set("page", String(p));
    return `/search?${q.toString()}`;
  };

  const scopeHref = (scope: "all" | "city" | "intercity") => {
    const q = new URLSearchParams(sp);
    q.delete("page");
    if (scope === "all") q.delete("scope");
    else q.set("scope", scope);
    const qs = q.toString();
    return qs ? `/search?${qs}` : "/search";
  };
  const activeScope = result?.ok ? result.scope : "all";
  const hasFilters = KEYS.some((k) => k !== "sort" && k !== "scope" && values[k] !== "") || values.women || values.economy;

  return (
    <div className="page-wide">
      <PageBanner title="جستجوی سفر" subtitle="مسیر، تاریخ و هزینه را فیلتر کن و همسفر مناسبت را پیدا کن." art="search" />
      <div className="search-layout">
        <SearchFilters values={values} errors={result && !result.ok ? result.fields : {}} />
        <section className="stack" aria-live="polite">
          {failed ? <Alert tone="danger">در حال حاضر امکان جستجو نیست. کمی بعد دوباره تلاش کنید.</Alert> : null}
          {result && !result.ok ? <Alert tone="warning">فیلترها را اصلاح کنید.</Alert> : null}
          {result?.ok ? (
            <>
              <nav className="scope-tabs" aria-label="نوع سفر">
                {(
                  [
                    ["all", "همه", result.counts.all],
                    ["city", "داخل‌شهری", result.counts.city],
                    ["intercity", "بین‌شهری", result.counts.intercity],
                  ] as const
                ).map(([key, label, n]) => (
                  <Link key={key} href={scopeHref(key)} className="scope-tab" aria-current={activeScope === key ? "page" : undefined}>
                    {label} <span className="scope-count">{toPersianDigits(n)}</span>
                  </Link>
                ))}
              </nav>
              <p className="muted">{toPersianDigits(result.total)} سفر پیدا شد</p>
              {result.rides.length === 0 ? <SearchEmpty origin={values.origin} destination={values.destination} hasFilters={hasFilters || activeScope !== "all"} /> : null}
              {result.rides.map((r) => (
                <RideCardView key={r.id} ride={r} />
              ))}
              {result.total > result.pageSize ? (
                <nav className="pager" aria-label="صفحه‌بندی">
                  {result.page > 1 ? <Link className="btn btn-secondary" href={pageHref(result.page - 1)}>صفحه‌ی قبل</Link> : <span />}
                  <span className="muted">صفحه‌ی {toPersianDigits(result.page)}</span>
                  {result.page * result.pageSize < result.total ? <Link className="btn btn-secondary" href={pageHref(result.page + 1)}>صفحه‌ی بعد</Link> : <span />}
                </nav>
              ) : null}
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
