import { notFound } from "next/navigation";
import { customerText, hasFeature } from "@accelsmb/core";
import { findSite, needSite, pageMeta } from "@/server/storefront";
import { PlainPage } from "../plain";
import { EstimateForm } from "../simple-forms";
type Props = { params: Promise<{ tenant: string }> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f, "/estimate", `${customerText(f.site.locale, "askEstimate")}: ${f.site.name}`) : { title: "Not found", robots: { index: false } }; }
export default async function EstimatePage({ params }: Props) {
  const { site: s, base } = await needSite(params), purposes = (["catering", "gifting", "bridal", "tests"] as const).filter((p) => hasFeature(s.vertical, p));
  if (!purposes.length) notFound();
  return <PlainPage site={s} base={base} title={customerText(s.locale, "askEstimate")}><EstimateForm siteId={s.id} locale={s.locale} base={base} purposes={purposes} items={s.items.filter((i) => i.pricePaise > 0).map(({ id, name, pricePaise }) => ({ id, name, pricePaise }))} /></PlainPage>;
}
