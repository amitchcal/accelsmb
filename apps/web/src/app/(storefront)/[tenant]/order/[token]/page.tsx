import { notFound } from "next/navigation";
import { HttpError } from "@/server/errors";
import { track } from "@/server/orders";
import { needSite } from "@/server/storefront";
import { SiteFooter } from "../../footer";
import { OrderView } from "./view";
export const metadata = { title: "Order", robots: { index: false }, referrer: "no-referrer" };
export default async function TrackPage({ params, searchParams }: { params: Promise<{ tenant: string; token: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { site, base } = await needSite(params), { token } = await params, q = await searchParams, key = /^[A-Za-z0-9_-]{24}$/;
  if (!key.test(token)) notFound();
  const order = await track(site.id, token).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  return <><OrderView siteId={site.id} name={site.name} base={base} color={site.brand.color} locale={site.locale} token={token} initial={order} code={typeof q.confirm === "string" && key.test(q.confirm) ? q.confirm : null} payNow={q.pay === "1"} /><div className="no-print"><SiteFooter site={site} base={base} /></div></>;
}
