import { customerText } from "@accelsmb/core";
import { reportExists } from "@/server/files";
import { needSite } from "@/server/storefront";
import { PlainPage } from "../../plain";
import { ReportForm } from "../../simple-forms";
export const metadata = { title: "Report", robots: { index: false }, referrer: "no-referrer" };
export default async function ReportPage({ params }: { params: Promise<{ tenant: string; token: string }> }) {
  const { site: s, base } = await needSite(params), { token } = await params, there = /^[A-Za-z0-9_-]{24}$/.test(token) && (await reportExists(s.id, token));
  return <PlainPage site={s} base={base} title={customerText(s.locale, "report")}>{there ? <ReportForm siteId={s.id} locale={s.locale} token={token} /> : <p>{customerText(s.locale, "reportGone")}</p>}</PlainPage>;
}
