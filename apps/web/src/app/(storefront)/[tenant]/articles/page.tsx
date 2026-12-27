import { notFound } from "next/navigation";
import { customerText } from "@accelsmb/core";
import { findSite, needSite, pageMeta, oncePerPage, siteParts } from "@/server/storefront";
import { PageLinks } from "../content-parts";
import { PlainPage } from "../plain";
type Props = { params: Promise<{ tenant: string }> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f, "/articles", `${customerText(f.site.locale, "articles")}: ${f.site.name}`, `${customerText(f.site.locale, "articles")}: ${f.site.name}${f.site.profile.city ? `, ${f.site.profile.city}` : ""}`) : { title: "Not found", robots: { index: false } }; }
export default async function ArticleList({ params }: Props) {
  const { site: s, base } = await needSite(params), { articles } = await siteParts(s);
  if (!articles.length) notFound();
  return <PlainPage site={s} base={base} title={customerText(s.locale, "articles")}><PageLinks pages={oncePerPage(s, articles)} base={base} /></PlainPage>;
}
