import { notFound } from "next/navigation";
import { customerText, hasFeature } from "@accelsmb/core";
import { pickupPlaces } from "@/server/orders";
import { findSite, needSite, pageMeta } from "@/server/storefront";
import { SiteFooter } from "../footer";
import { OrderForm } from "./form";

type Props = { params: Promise<{ tenant: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export async function generateMetadata({ params }: Props) {
  const f = await findSite(params);
  return f?.site.modules.ordering ? pageMeta(f, "/order", `${customerText(f.site.locale, "orderOnline")}: ${f.site.name}`) : { title: "Not found", robots: { index: false } };
}
export default async function OrderPage({ params, searchParams }: Props) {
  const { site: s, base } = await needSite(params), q = await searchParams;
  if (!s.modules.ordering) notFound();
  const items = s.items.filter((i) => i.pricePaise > 0), known = new Set(items.map((i) => i.id));
  // An item sold in several sizes is shown as one line for each size.
  const sized = new Set(items.filter((i) => i.attributes.options?.length).map((i) => i.id));
  const rows = items.flatMap(({ attributes: a, ...i }) => (a.options?.length ? a.options.flatMap((o, n) => (o.pricePaise ? [{ ...i, key: `${i.id}:${n}`, option: n, name: `${i.name}, ${o.label}`, pricePaise: o.pricePaise }] : [])) : [{ ...i, key: i.id }]));
  // A basket from WhatsApp or a call arrives as "item:quantity" pairs. Anything unknown is ignored.
  const basket = Object.fromEntries((typeof q.items === "string" ? q.items : "").split(",").map((p) => p.split(":")).filter(([id, n]) => known.has(id ?? "") && /^[1-9]\d?$/.test(n ?? "")).map(([id, n]) => [sized.has(id!) ? `${id}:0` : id!, Math.min(50, Number(n))]));
  return (
    <><OrderForm siteId={s.id} name={s.name} base={base} locale={s.locale} items={rows} preorder={hasFeature(s.vertical, "preorder")} outlets={await pickupPlaces(s.id)} given={basket} channel={q.from === "whatsapp" || q.from === "voice" ? q.from : "pwa"} phone={s.profile.phone} />
      <SiteFooter site={s} base={base} /></>
  );
}
