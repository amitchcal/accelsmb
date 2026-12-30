import { notFound } from "next/navigation";
import { viewBooking } from "@/server/bookings";
import { HttpError } from "@/server/errors";
import { needSite } from "@/server/storefront";
import { SiteFooter } from "../../footer";
import { Booking } from "./view";
export const metadata = { title: "Booking", robots: { index: false }, referrer: "no-referrer" };
export default async function BookingPage({ params }: { params: Promise<{ tenant: string; token: string }> }) {
  const { site, base } = await needSite(params), { token } = await params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(token)) notFound();
  const booking = await viewBooking(site.id, token).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  return <><Booking siteId={site.id} name={site.name} base={base} locale={site.locale} token={token} initial={booking} /><SiteFooter site={site} base={base} /></>;
}
