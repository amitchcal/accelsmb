import { notFound } from "next/navigation";
import { customerText } from "@accelsmb/core";
import { bookingChoices } from "@/server/bookings";
import { findSite, needSite, pageMeta } from "@/server/storefront";
import { SiteFooter } from "../footer";
import { BookForm } from "./form";
type Props = { params: Promise<{ tenant: string }> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f, "/book", `${customerText(f.site.locale, "book")}: ${f.site.name}`) : { title: "Not found", robots: { index: false } }; }
export default async function BookPage({ params }: Props) {
  const { site: s, base } = await needSite(params), choices = await bookingChoices(s.id);
  if (!choices.length) notFound();
  return <><BookForm siteId={s.id} name={s.name} base={base} locale={s.locale} choices={choices.map(({ id, name, kind, advancePaise, seats, outletName }) => ({ id, name, kind, advancePaise, seats, outletName }))} services={s.items.map(({ id, name, pricePaise }) => ({ id, name, pricePaise }))} /><SiteFooter site={s} base={base} /></>;
}
