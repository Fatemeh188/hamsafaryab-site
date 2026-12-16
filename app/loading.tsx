import { Skeleton } from "../components/ui/Card";

export default function Loading() {
  return (
    <div className="container section" aria-busy="true" aria-label="در حال بارگذاری">
      <div className="stack">
        <Skeleton height={36} width="40%" />
        <Skeleton height={20} width="70%" />
        <Skeleton height={160} />
        <Skeleton height={160} />
      </div>
    </div>
  );
}
