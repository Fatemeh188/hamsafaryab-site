import { notFound } from "next/navigation";
import { DesignSystemShowcase } from "../../components/DesignSystemShowcase";

export const metadata = { title: "سیستم طراحی", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** فقط برای توسعه/preview؛ در production وجود ندارد (۴۰۴) */
export default function DesignSystemPage() {
  if (process.env.APP_ENV === "production") notFound();
  return <DesignSystemShowcase />;
}
