import { CalendarDays, MapPin, MessageCircle, Phone, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { DAYS, clock, customerText, dayName, formatPaise, isOpen, type CustomerKey } from "@accelsmb/core";
import { findSite, needSite, pageMeta, picture, pictureKinds, oncePerPage, siteParts, structuredData } from "@/server/storefront";
import { PageLinks } from "./content-parts";
import { Dock } from "./dock";
import { SiteFooter } from "./footer";
import { ContactForm } from "./simple-forms";

type Props = { params: Promise<{ tenant: string }> };
export async function generateMetadata({ params }: Props) { const f = await findSite(params); return f ? pageMeta(f) : { title: "Not found", robots: { index: false } }; }

const readable = (phone: string) => phone.replace(/^(\+91)(\d{5})(\d{5})$/, "$1 $2 $3");

export default async function SiteHome({ params }: Props) {
  const { site: s, base, url } = await needSite(params);
  const t = (k: CustomerKey) => customerText(s.locale, k), p = s.profile;
  const place = [p.address, p.city].filter(Boolean).join(", ");
  const map = p.mapsUrl || (place && `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name}, ${place}`)}`);
  const wa = p.whatsapp && `https://wa.me/${p.whatsapp.slice(1)}`, open = isOpen(p.hours);
  const hero = s.media.find((m) => m.kind === "hero"), photos = s.media.filter((m) => m.kind === "gallery");
  const groups = [...Map.groupBy(s.items, (i) => i.category)];
  const { articles: allArticles, areas: allAreas, canBook, estimates } = await siteParts(s), articles = oncePerPage(s, allArticles), areas = oncePerPage(s, allAreas);
  const ways = ([["send", "sendPicture", pictureKinds(s).length > 0], ["estimate", "askEstimate", estimates], ["club", "club", s.modules.club]] as const).filter(([, , on]) => on);
  const heading = "sign-type mb-5 text-4xl sm:text-5xl";
  const jump = [["offer", groups.length > 0], ["about", !!p.about], ["questions", s.faqs.length > 0], ["articles", articles.length > 0], ["areasServed", areas.length > 0], ["visit", true]] as const;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(s, url) }} />
      <header className="on-shop p-3 pt-[max(.75rem,env(safe-area-inset-top))] sm:p-4">
        <div className={`sign-frame overflow-hidden ${hero ? "lg:grid lg:grid-cols-[1.15fr_1fr]" : ""}`}>
          <div className="grid content-between gap-10 p-5 sm:p-10">
            <div>
              <h1 className="sign-type text-[clamp(3rem,11vw,6.5rem)]">{s.name}</h1>
              {s.brand.tagline && <p className="mt-3 max-w-xl text-xl sm:text-2xl">{s.brand.tagline}</p>}
            </div>
            <div className="grid gap-5">
              <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
                {p.phone && <a href={`tel:${p.phone}`} className="sign-type text-[clamp(1.9rem,7vw,3.25rem)] tabular-nums">{readable(p.phone)}</a>}
                <p className="text-lg">{open !== null && <strong>{t(open ? "openNow" : "closedNow")}</strong>}{place && <span className="block">{place}</span>}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                {s.modules.ordering && <Link href={`${base}/order`} className="shop-btn bg-white text-ink"><ShoppingBag size={22} aria-hidden />{t("orderOnline")}</Link>}
                {canBook && <Link href={`${base}/book`} className={`shop-btn ${s.modules.ordering ? "border-2 border-current" : "bg-white text-ink"}`}><CalendarDays size={22} aria-hidden />{t("book")}</Link>}
                {wa && <a href={wa} className={`shop-btn ${s.modules.ordering || canBook ? "border-2 border-current" : "bg-white text-ink"}`}><MessageCircle size={22} aria-hidden />{t("whatsapp")}</a>}
                {map && <a href={map} className="shop-btn border-2 border-current"><MapPin size={22} aria-hidden />{t("directions")}</a>}
              </div>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed when uploaded */}
          {hero && <img src={picture(hero.id)} alt={hero.alt} width={hero.width} height={hero.height} fetchPriority="high" className="aspect-[4/3] size-full object-cover lg:aspect-auto lg:max-h-[44rem]" />}
        </div>
      </header>
      <nav aria-label={s.name} className="mx-auto flex max-w-6xl flex-wrap gap-x-6 px-5 pt-3 sm:px-8">{jump.filter(([, show]) => show).map(([id]) => <a key={id} href={`#${id}`} className="flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">{t(id)}</a>)}{ways.map(([to, label]) => <Link key={to} href={`${base}/${to}`} className="flex min-h-11 items-center font-semibold underline-offset-4 hover:underline">{t(label)}</Link>)}</nav>
      <main className="mx-auto grid max-w-6xl gap-16 px-5 py-10 sm:px-8 sm:py-14">
        {groups.length > 0 && <section id="offer" className="scroll-mt-6"><h2 className={heading}>{t("offer")}</h2>
          <div className="gap-x-14 md:columns-2">{groups.map(([category, items]) => (
            <div key={category} className="mb-9 break-inside-avoid"><h3 className="mb-2 text-2xl font-bold">{category}</h3>
              <ul className="grid gap-3">{items.map((i) => (
                <li key={i.id}><div className="flex items-end gap-2 text-lg"><span className={i.inStock ? "" : "text-muted"}>{i.name}</span><span className="leader" aria-hidden /><span className="font-semibold tabular-nums">{i.pricePaise ? formatPaise(i.pricePaise) : t(s.features.includes("products") ? "askUs" : "askPrice")}</span></div>
                  {!!i.attributes.options?.length && <p className="tabular-nums">{i.attributes.options.map((o) => `${o.label} ${formatPaise(o.pricePaise)}`).join(", ")}</p>}
                  {i.description && <p className="max-w-prose text-muted">{i.description}</p>}{!i.inStock && <p className="font-semibold text-bad">{t("unavailable")}</p>}</li>))}</ul></div>))}</div></section>}
        {(p.about || photos.length > 0) && <div className="grid gap-10">
          {p.about && <section id="about" className="scroll-mt-6"><h2 className={heading}>{t("about")}</h2><p className="max-w-prose whitespace-pre-line text-xl leading-relaxed">{p.about}</p></section>}
          {photos.length > 0 && <section aria-label={t("photos")} className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 sm:mx-0 sm:px-0" tabIndex={0}>{photos.map((m) => (
            // eslint-disable-next-line @next/next/no-img-element -- already sized and compressed when uploaded
            <img key={m.id} src={picture(m.id)} alt={m.alt} width={m.width} height={m.height} loading="lazy" className="h-64 w-auto max-w-[85vw] shrink-0 snap-start rounded-lg object-cover sm:h-80" />))}</section>}
        </div>}
        {s.faqs.length > 0 && <section id="questions" className="scroll-mt-6"><h2 className={heading}>{t("questions")}</h2>
          <dl className="grid gap-x-14 gap-y-7 md:grid-cols-2">{s.faqs.map((f) => <div key={f.question}><dt><h3 className="text-xl font-bold">{f.question}</h3></dt><dd className="mt-1 max-w-prose whitespace-pre-line text-lg">{f.answer}</dd></div>)}</dl></section>}
        {articles.length > 0 && <section id="articles" className="scroll-mt-6"><h2 className={heading}><Link href={`${base}/articles`} className="underline-offset-8 hover:underline">{t("articles")}</Link></h2><PageLinks pages={articles.slice(0, 3)} base={base} /></section>}
        {areas.length > 0 && <section id="areasServed" className="scroll-mt-6"><h2 className={heading}><Link href={`${base}/areas`} className="underline-offset-8 hover:underline">{t("areasServed")}</Link></h2><PageLinks pages={areas.slice(0, 12)} base={base} short /></section>}
        <section id="visit" className="scroll-mt-6"><h2 className={heading}>{t("visit")}</h2>
          <div className="grid gap-10 md:grid-cols-2">
            <address className="grid content-start justify-items-start gap-2 text-xl not-italic">{place && <p>{place}</p>}
              {p.phone && <a href={`tel:${p.phone}`} className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"><Phone size={20} aria-hidden />{readable(p.phone)}</a>}
              {p.email && <a href={`mailto:${p.email}`} className="inline-flex min-h-11 items-center break-all underline underline-offset-4">{p.email}</a>}
              {map && <a href={map} className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4"><MapPin size={20} aria-hidden />{t("directions")}</a>}</address>
            {DAYS.some((d) => p.hours[d] !== undefined) && <div><h3 className="mb-2 text-2xl font-bold">{t("hours")}</h3>
              <dl className="grid max-w-md gap-1 text-lg">{DAYS.map((d) => { const h = p.hours[d]; return h === undefined ? null : <div key={d} className="flex items-end gap-2"><dt>{dayName(s.locale, d)}</dt><span className="leader" aria-hidden /><dd className="tabular-nums">{h ? `${clock(h.open)} – ${clock(h.close)}` : t("closed")}</dd></div>; })}</dl></div>}
          </div></section>
        <section id="message" className="max-w-2xl scroll-mt-6"><h2 className={heading}>{t("contactForm")}</h2><ContactForm siteId={s.id} locale={s.locale} /></section>
      </main>
      <SiteFooter site={s} base={base} />
      <Dock order={s.modules.ordering ? `${base}/order` : ""} siteId={s.id} name={s.name} locale={s.locale} chat={s.modules.chatbot} phone={p.phone} whatsapp={wa} privacy={`${base}/privacy`} />
    </>
  );
}
