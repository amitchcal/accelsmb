import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DAYS, ESTIMATE_FEATURES, LANGUAGE_CODES, VERTICAL_PRESETS, formatPaise, textOn } from "@accelsmb/core";
import { hoursLines } from "./knowledge";
import { appUrl, siteUrl } from "./site-url";
import { bookingChoices } from "./bookings";
import { contentPicture, livePages, type LivePage } from "./pages";
import { getSite, type Site } from "./site";

const load = cache(getSite);
/** `base` is where links start: nothing on the client's own domain, "/short-name" on ours. */
export async function findSite(params: Promise<{ tenant: string }>): Promise<{ site: Site; base: string; url: string } | null> {
  let key: string;
  try { key = decodeURIComponent((await params).tenant); } catch { return null; }
  const site = await load(key);
  return site && { site, base: key.startsWith("d~") ? "" : `/${site.slug}`, url: siteUrl(site) };
}
export async function needSite(params: Promise<{ tenant: string }>) { return (await findSite(params)) ?? notFound(); }

/** Which pictures this kind of business can use: a shopping list, a prescription, a test slip or a student's question. */
export const pictureKinds = (s: Pick<Site, "features" | "modules">) => (s.modules.files ? ([["lists", "list"], ["prescriptions", "prescription"], ["tests", "lab_slip"], ["doubts", "doubt"]] as const).filter(([f]) => s.features.includes(f)).map(([, k]) => k) : []);

const cut = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…`);
export function siteTitle(s: Site) {
  const place = s.profile.city ? `${s.name}, ${s.profile.city}` : s.name, full = s.brand.tagline ? `${place}: ${s.brand.tagline}` : `${place}: ${VERTICAL_PRESETS[s.vertical].label}`;
  return full.length <= 60 ? full : place;
}
export const siteDescription = (s: Site) => cut((s.profile.about || `${s.name}${s.profile.city ? ` in ${s.profile.city}` : ""}${s.profile.areas.length ? `, serving ${s.profile.areas.slice(0, 4).join(", ")}` : ""}. ${s.brand.tagline || "Prices, timings and directions."} Call or message us on WhatsApp.`).replace(/\s+/g, " "), 158);
export const picture = (id: string) => `/api/v1/media/${id}`;

/** The browser-tab picture: the first letter of the name on the shop's colour. */
const badge = (s: Site) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${s.brand.color}"/><text x="32" y="45" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="38" fill="${textOn(s.brand.color)}">${([...s.name.replace(/[<&]/g, "")][0] ?? "").toUpperCase()}</text></svg>`)}`;

export function pageMeta({ site, url }: { site: Site; url: string }, path = "", title = siteTitle(site), description = siteDescription(site)): Metadata {
  const hero = site.media.find((m) => m.kind === "hero") ?? site.media[0];
  return {
    metadataBase: new URL(appUrl()), title, description, icons: { icon: badge(site) }, alternates: { canonical: `${url}${path}` },
    openGraph: { type: "website", title, description, url: `${url}${path}`, siteName: site.name, ...(hero ? { images: [{ url: picture(hero.id), width: hero.width, height: hero.height, alt: hero.alt }] } : {}) },
    twitter: { card: hero ? "summary_large_image" : "summary" },
  };
}

/** A page about one subject: its own title, description, address and photo. */
export function articleMeta(f: { site: Site; url: string }, p: LivePage): Metadata {
  const meta = pageMeta(f, p.path, p.title, p.description);
  // Each language version names all the others and itself, so that a search shows people the one they read.
  const own = p.versions.find((v) => v.locale === f.site.locale) ?? p.versions[0], languages = p.versions.length > 1 ? { languages: { ...Object.fromEntries(p.versions.map((v) => [LANGUAGE_CODES[v.locale], `${f.url}${v.path}`])), "x-default": `${f.url}${own!.path}` } } : {};
  return { ...meta, alternates: { ...meta.alternates, ...languages }, openGraph: { ...meta.openGraph, type: "article", publishedTime: p.firstAt, modifiedTime: p.at, ...(p.photo ? { images: [{ url: contentPicture(p.photo.id), width: p.photo.width, height: p.photo.height, alt: p.photo.alt }] } : {}) } as Metadata["openGraph"] };
}
/** The same title, dates, author and photo that the reader sees. */
export function articleData(s: Site, url: string, p: LivePage): string {
  const business = { "@type": VERTICAL_PRESETS[s.vertical].schemaType, "@id": `${url}#business`, name: s.name, url, ...(s.profile.phone ? { telephone: s.profile.phone } : {}), ...(p.area ? { areaServed: { "@type": "Place", name: p.area.name } } : {}) };
  const article = p.kind === "article" ? [{ "@type": "Article", headline: p.title, inLanguage: LANGUAGE_CODES[p.locale], description: p.description, mainEntityOfPage: `${url}${p.path}`, datePublished: p.firstAt, dateModified: p.at, ...(p.photo ? { image: `${appUrl()}${contentPicture(p.photo.id)}` } : {}), author: p.author ? { "@type": "Person", name: p.author } : { "@id": `${url}#business` }, publisher: { "@id": `${url}#business` } }] : [];
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [business, ...article] }).replace(/</g, "\\u003c");
}
/** One entry for each page: in the language of the website, or in the first language it has. The page itself leads to the others. */
export const oncePerPage = (s: Pick<Site, "locale">, pages: LivePage[]) => pages.filter((p) => p.path === (p.versions.find((v) => v.locale === s.locale) ?? p.versions[0])?.path);
/** What this client's website has besides the home page, for links and the sitemap. */
export async function siteParts(s: Site) {
  const pages = await livePages(s), estimates = s.modules.bills && ESTIMATE_FEATURES.some((f) => s.features.includes(f));
  return { articles: pages.filter((p) => p.kind === "article"), areas: pages.filter((p) => p.kind === "area"), canBook: (await bookingChoices(s.id)).length > 0, estimates };
}
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
export async function sitemap(s: Site, url: string): Promise<string> {
  const { articles, areas, canBook, estimates } = await siteParts(s), at = (path: string, day = "") => `<url><loc>${xml(url + path)}</loc>${day && `<lastmod>${day}</lastmod>`}</url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[at("", s.updatedAt), s.modules.ordering && at("/order"), canBook && at("/book"), estimates && at("/estimate"), s.modules.club && at("/club"), articles.length > 0 && at("/articles"), areas.length > 0 && at("/areas"), ...[...articles, ...areas].map((p) => at(p.path, p.at)), at("/privacy"), at("/terms")].filter(Boolean).join("")}</urlset>\n`;
}

const LONG_DAY = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
/** What search engines and AI assistants read. Every fact here is also visible on the page. */
export function structuredData(s: Site, url: string): string {
  const p = s.profile, open = DAYS.flatMap((d) => { const h = p.hours[d]; return h ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: `https://schema.org/${LONG_DAY[d]}`, opens: h.open, closes: h.close }] : []; });
  const business = {
    "@type": VERTICAL_PRESETS[s.vertical].schemaType, "@id": `${url}#business`, name: s.name, url, description: siteDescription(s),
    ...(p.legalName ? { legalName: p.legalName } : {}), ...(p.phone ? { telephone: p.phone } : {}), ...(p.email ? { email: p.email } : {}),
    ...(p.address || p.city ? { address: { "@type": "PostalAddress", ...(p.address ? { streetAddress: p.address } : {}), ...(p.city ? { addressLocality: p.city } : {}), addressCountry: "IN" } } : {}),
    ...(p.areas.length ? { areaServed: p.areas.map((name) => ({ "@type": "Place", name: p.city ? `${name}, ${p.city}` : name })) } : {}),
    ...(open.length ? { openingHoursSpecification: open } : {}), ...(s.media.length ? { image: s.media.map((m) => `${appUrl()}${picture(m.id)}`) } : {}),
    ...(p.mapsUrl ? { hasMap: p.mapsUrl } : {}), ...(p.socialLinks.length ? { sameAs: p.socialLinks } : {}),
  };
  const faq = s.faqs.length ? [{ "@type": "FAQPage", "@id": `${url}#questions`, mainEntity: s.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }] : [];
  // "<" is written as a code so text typed by a person can never close the script element.
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [business, ...faq] }).replace(/</g, "\\u003c");
}
/** The same facts as plain text, for AI assistants that look for /llms.txt. */
export async function llmsText(s: Site, url: string): Promise<string> {
  const { articles, areas } = await siteParts(s), links = (l: LivePage[]) => l.map((p) => `[${p.title}](${url}${p.path}): ${p.description}`);
  const p = s.profile, part = (title: string, lines: string[]) => (lines.length ? `\n## ${title}\n\n${lines.map((l) => `- ${l.replace(/\s+/g, " ")}`).join("\n")}\n` : "");
  return `# ${s.name}\n\n> ${siteDescription(s)}\n` +
    part("Contact", [`Website: ${url}`, ...(p.phone ? [`Phone: ${p.phone}`] : []), ...(p.whatsapp ? [`WhatsApp: ${p.whatsapp}`] : []), ...(p.address || p.city ? [`Address: ${[p.address, p.city].filter(Boolean).join(", ")}`] : [])]) +
    part("Areas served", [...p.areas, ...links(areas)]) + part("Opening hours", hoursLines(p)) + part("Prices", s.items.map((i) => `${i.name} (${i.category})${i.pricePaise ? `: ${formatPaise(i.pricePaise)}` : ""}`)) + part("Questions", s.faqs.map((f) => `${f.question} ${f.answer}`)) + part("Articles", links(articles));
}
