import { notFound } from "next/navigation";
import { customerText } from "@accelsmb/core";
import { reviewOpen } from "@/server/site";
import { needSite } from "@/server/storefront";
import { PlainPage } from "../../plain";
import { RateForm } from "./form";
export const metadata = { title: "Review", robots: { index: false } };
export default async function Review({ params }: { params: Promise<{ tenant: string; token: string }> }) {
  const { site, base } = await needSite(params), { token } = await params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(token) || !(await reviewOpen(site.id, token))) notFound();
  return <PlainPage site={site} base={base} title={customerText(site.locale, "rateTitle")}><RateForm siteId={site.id} token={token} locale={site.locale} google={site.profile.googleReviewUrl} /></PlainPage>;
}
