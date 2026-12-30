import { notFound } from "next/navigation";
import { viewBill } from "@/server/bills";
import { HttpError } from "@/server/errors";
import { needSite } from "@/server/storefront";
import { SiteFooter } from "../../footer";
import { BillPage } from "./view";
export const metadata = { title: "Bill", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ tenant: string; token: string }> }) {
  const { site, base } = await needSite(params), { token } = await params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(token)) notFound();
  const bill = await viewBill(site.id, token).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  return <><BillPage key={token} siteId={site.id} name={site.name} base={base} color={site.brand.color} locale={site.locale} token={token} initial={bill} /><div className="no-print"><SiteFooter site={site} base={base} /></div></>;
}
