import { notFound } from "next/navigation";
import { customerText } from "@accelsmb/core";
import { findSite, needSite, pageMeta, oncePerPage, siteParts } from "@/server/storefront";
import { PageLinks } from "../content-parts";
import { PlainPage } from "../plain";
type Props = { params: Promise<{ tenant: string }> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f, "/areas", `${customerText(f.site.locale, "areasServed")}: ${f.site.name}`, `${customerText(f.site.locale, "areasServed")}: ${f.site.name}${f.site.profile.city ? `, ${f.site.profile.city}` : ""}`) : { title: "Not found", robots: { index: false } }; }
export default async function AreaList({ params }: Props) {
  const { site: s, base } = await needSite(params), { areas } = await siteParts(s);
  if (!areas.length) notFound();
  return <PlainPage site={s} base={base} title={customerText(s.locale, "areasServed")}><PageLinks pages={oncePerPage(s, areas)} base={base} /></PlainPage>;
}
