import { CalendarDays, MessageCircle, Phone, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { LANGUAGE_CODES, LOCALE_NAMES, customerText, dayText, formatPaise, istDay } from "@accelsmb/core";
import { PageBody } from "@/components/page-body";
import { contentPicture, type LivePage } from "@/server/pages";
import type { Site } from "@/server/site";
import { articleData, oncePerPage, siteParts } from "@/server/storefront";
import { PlainPage } from "./plain";
import { ContactForm } from "./simple-forms";

export const PageLinks = ({ pages, base, short }: { pages: LivePage[]; base: string; short?: boolean }) => (
  <ul className={short ? "flex flex-wrap gap-x-8 gap-y-1 text-lg" : "grid gap-6 md:grid-cols-3"}>{pages.map((p) => <li key={p.path}><Link href={`${base}${p.path}`} className="inline-flex min-h-11 items-center text-xl font-bold underline underline-offset-4">{p.area?.name ?? p.title}</Link>{!short && <p className="text-lg text-muted">{p.description}</p>}</li>)}</ul>
);
/** One article or area page, with every way to order, book or ask on the page itself. */
export async function ContentPage({ site: s, base, url, page: p }: { site: Site; base: string; url: string; page: LivePage }) {
  const t = (k: Parameters<typeof customerText>[1]) => customerText(p.locale, k), { articles, areas, canBook } = await siteParts(s), wa = s.profile.whatsapp && `https://wa.me/${s.profile.whatsapp.slice(1)}?text=${encodeURIComponent(p.code ? `${p.title} [${p.code}]` : p.title)}`;
  const here = p.kind === "area" ? areas : articles, siblings = p.versions.map((x) => x.path), alike = here.filter((x) => x.locale === p.locale), more = (alike.length > 1 ? alike : oncePerPage(s, here)).filter((x) => !siblings.includes(x.path)).slice(0, 12), v = p.service, btn = "shop-btn border-2 border-current";
  const served = v && t(({ delivery: "deliverHere", outlet: "outletHere", visit: "visitHere" } as const)[v.how]).replace("{n}", v.outlet).replace("{k}", String(Math.max(1, Math.round(v.km)))).replace("{f}", v.feePaise === null ? "" : formatPaise(v.feePaise));
  return (
    <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleData(s, url, p) }} />
      <PlainPage site={s} base={base} title={p.title} lang={LANGUAGE_CODES[p.locale]}>
        {p.versions.length > 1 && <p className="flex flex-wrap gap-x-4">{t("readIn")}{p.versions.filter((v) => v.path !== p.path).map((v) => <Link key={v.path} href={`${base}${v.path}`} hrefLang={LANGUAGE_CODES[v.locale]} lang={LANGUAGE_CODES[v.locale]} className="font-semibold underline underline-offset-4">{LOCALE_NAMES[v.locale]}</Link>)}</p>}
        {p.kind === "article" && <p className="text-muted">{t("writtenBy").replace("{n}", p.author || s.name)}, <time dateTime={p.firstAt}>{dayText(istDay(new Date(p.firstAt)), p.locale)}</time></p>}
        {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed when uploaded */}
        {p.photo && <img src={contentPicture(p.photo.id)} alt={p.photo.alt} width={p.photo.width} height={p.photo.height} fetchPriority="high" className="h-auto max-h-[34rem] w-full rounded-lg object-cover" />}
        {served && <p className="text-xl font-semibold">{served}</p>}
        <PageBody text={p.body} />
        {p.area && p.area.facts.length > 0 && <section className="grid gap-2"><h2 className="mt-4 text-2xl font-bold">{t("goodToKnow").replace("{n}", p.area.name)}</h2><ul className="grid list-disc gap-1 pl-6">{p.area.facts.map((f) => <li key={f}>{f}</li>)}</ul></section>}
        <div className="on-shop mt-6 flex flex-wrap gap-3 rounded-lg p-5">
          {s.modules.ordering && <Link href={`${base}/order`} className="shop-btn bg-white text-ink"><ShoppingBag size={22} aria-hidden />{t("orderOnline")}</Link>}
          {canBook && <Link href={`${base}/book`} className={btn}><CalendarDays size={22} aria-hidden />{t("book")}</Link>}
          {wa && <a href={wa} className={btn}><MessageCircle size={22} aria-hidden />{t("whatsapp")}</a>}
          {s.profile.phone && <a href={`tel:${s.profile.phone}`} className={btn}><Phone size={22} aria-hidden />{t("call")}</a>}</div>
        <section className="mt-6 grid gap-3"><h2 className="text-2xl font-bold">{t("contactForm")}</h2><ContactForm siteId={s.id} locale={p.locale} /></section>
        {more.length > 0 && <nav aria-label={t(p.kind === "area" ? "areasServed" : "articles")} className="mt-6 grid gap-2"><h2 className="text-2xl font-bold">{t(p.kind === "area" ? "areasServed" : "articles")}</h2><PageLinks pages={more} base={base} short /></nav>}
      </PlainPage></>
  );
}
