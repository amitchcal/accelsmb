import { notFound } from "next/navigation";
import { customerText } from "@accelsmb/core";
import { findSite, needSite, pageMeta } from "@/server/storefront";
import { PlainPage } from "../plain";
import { ClubForm } from "../simple-forms";
type Props = { params: Promise<{ tenant: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f, "/club", `${customerText(f.site.locale, "club")}: ${f.site.name}`) : { title: "Not found", robots: { index: false } }; }
export default async function ClubPage({ params, searchParams }: Props) {
  const { site: s, base } = await needSite(params), { ref } = await searchParams;
  if (!s.modules.club) notFound();
  return <PlainPage site={s} base={base} title={customerText(s.locale, "club")}><p className="mb-3 text-xl">{customerText(s.locale, "clubHelp")}</p><ClubForm siteId={s.id} locale={s.locale} friend={typeof ref === "string" ? ref : undefined} /></PlainPage>;
}
