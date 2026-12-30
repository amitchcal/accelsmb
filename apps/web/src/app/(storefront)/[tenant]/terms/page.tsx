import { findSite, needSite, pageMeta } from "@/server/storefront";
import { PlainPage } from "../plain";
type Props = { params: Promise<{ tenant: string }> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f, "/terms", `Terms of use, ${f.site.name}`, `How prices, availability and AI replies work on the ${f.site.name} website, and how to confirm details with our team.`) : {}; }
export default async function Terms({ params }: Props) {
  const { site, base } = await needSite(params), p = site.profile, h = "mt-4 text-2xl font-bold";
  return (
    <PlainPage site={site} base={base} title="Terms of use" lang="en">
      <p>This website is run for {p.legalName || site.name}.</p>
      <h2 className={h}>Prices and availability</h2>
      <p>We keep prices, timings and availability up to date, but they can change during the day. Our team confirms the final price before you buy or book.</p>
      <h2 className={h}>AI replies</h2>
      <p>An AI assistant answers first in the chat and on some calls. It can make mistakes. Please confirm anything important with our team{p.phone && <> on <a className="underline" href={`tel:${p.phone}`}>{p.phone}</a></>}. Do not use it for emergencies.</p>
      <h2 className={h}>Fair use</h2>
      <p>Please do not send abusive messages or anything unlawful, or try to disrupt this website.</p>
    </PlainPage>
  );
}
