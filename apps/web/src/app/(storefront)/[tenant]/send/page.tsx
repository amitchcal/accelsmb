import { notFound } from "next/navigation";
import { customerText } from "@accelsmb/core";
import { findSite, needSite, pageMeta, pictureKinds } from "@/server/storefront";
import { PlainPage } from "../plain";
import { PictureForm } from "../simple-forms";
type Props = { params: Promise<{ tenant: string }> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f, "/send", `${customerText(f.site.locale, "sendPicture")}: ${f.site.name}`) : { title: "Not found", robots: { index: false } }; }
export default async function SendPage({ params }: Props) {
  const { site: s, base } = await needSite(params), kinds = pictureKinds(s);
  if (!kinds.length) notFound();
  return <PlainPage site={s} base={base} title={customerText(s.locale, "sendPicture")}><PictureForm siteId={s.id} locale={s.locale} kinds={kinds} /></PlainPage>;
}
