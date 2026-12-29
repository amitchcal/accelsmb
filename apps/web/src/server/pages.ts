import { createHmac } from "node:crypto";
import { cache } from "react";
import { contentOn, partOf, servesArea, showPrices, customerText, isLocale, type AreaService, type ContentArea, type Locale } from "@accelsmb/core";
import { as } from "./common";
import { outletsFor, ownDomain } from "./content";
import { getDb } from "./db";
import { notFound } from "./errors";
import { isLocal } from "./llm";
import type { Site } from "./site";
import { appUrl } from "./site-url";
import { bot } from "./usage";
import { same } from "./whatsapp";

/** One article or area page as visitors see it (ORG-07, ORG-08). */
export interface LivePage { kind: "article" | "area"; path: string; slug: string; title: string; description: string; author: string; body: string; photo: { id: string; alt: string; width: number; height: number } | null; area: ContentArea | null; service: AreaService | null; /** Goes into a WhatsApp message, so that the enquiry shows which page it came from. */ code: string | null; firstAt: string; at: string; locale: Locale; /** The same page in every language it is on the website in, itself included. */ versions: { locale: Locale; path: string }[] }
export const contentPicture = (id: string) => `/api/v1/content-photos/${id}`;

/** Every page that is on the website now, the newest first. A page leaves with its switch, with the domain, or when its area is no longer served. */
export const livePages = cache(async (s: Site): Promise<LivePage[]> => {
  if (!ownDomain(s) || !(contentOn(s, "content_articles") || contentOn(s, "content_areas"))) return [];
  return as(bot(s.id), async (tx) => {
    const rows = await tx.query<{ kind: "article" | "area"; slug: string; idea: string; live: { title: string; description: string; author: string; body: string; area: ContentArea | null; locale?: string }; photo: LivePage["photo"]; code: string | null; firstAt: Date; at: Date }>(
      `select c.kind, c.slug, c.live, c.idea_id as idea, c.first_live_at as "firstAt", c.live_at as at, case when p.id is not null then json_build_object('id', p.id, 'alt', p.alt, 'width', p.width, 'height', p.height) end as photo, k.code
       from content_items c left join content_photos p on p.tenant_id = c.tenant_id and p.id = (c.live->>'photoId')::uuid left join source_links k on k.tenant_id = c.tenant_id and k.content_id = c.id where c.tenant_id = $1 and c.live is not null order by c.first_live_at desc limit 500`, [s.id]);
    const outlets = rows.some((r) => r.kind === "area") ? await outletsFor(tx, s.id) : [];
    const items = s.items.map((i) => ({ name: i.name, description: "", prices: i.attributes.options?.length ? i.attributes.options.map((o) => ({ label: o.label, paise: o.pricePaise })) : [{ label: "", paise: i.pricePaise }] }));
    const pages = rows.flatMap(({ live, ...r }): (LivePage & { idea: string })[] => {
      const service = live.area && servesArea(live.area, outlets, s.modules.ordering);
      if (!contentOn(s, partOf("website", r.kind)) || (r.kind === "area" && !service)) return [];
      const locale = isLocale(live.locale) ? live.locale : s.locale, none = customerText(locale, s.features.includes("products") ? "askUs" : "askPrice");
      return [{ idea: r.idea, locale, versions: [], kind: r.kind, slug: r.slug, path: `/${r.kind === "area" ? "areas" : "articles"}/${r.slug}`, title: live.title, author: live.author, area: live.area, service, photo: r.photo, code: r.code, description: showPrices(live.description, items, none), body: showPrices(live.body, items, none), firstAt: new Date(r.firstAt).toISOString(), at: new Date(r.at).toISOString() }];
    });
    return pages.map(({ idea, ...p }) => ({ ...p, versions: pages.filter((x) => x.idea === idea).map((x) => ({ locale: x.locale, path: x.path })) }));
  });
});
const photoKey = (id: string, until: string) => { const secret = process.env.AUTH_SECRET || (isLocal() ? "local-development-only" : ""); if (!secret) throw new Error("AUTH_SECRET is required in production"); return createHmac("sha256", secret).update(`photo:${id}:${until}`).digest("base64url"); };
export const photoAddress = (id: string) => { const until = String(Date.now() + 3_600_000); return `${appUrl()}${contentPicture(id)}?until=${until}&sig=${photoKey(id, until)}`; };
/** A page's photo is open to everyone only while the page is on the website. */
export async function publicPhoto(photoId: string, req: Request): Promise<Response> {
  const q = new URL(req.url).searchParams;
  if (q.has("sig")) {
    // Instagram, Facebook and Google fetch a photo from an address. This one works for an hour and only for this photo.
    if (Number(q.get("until")) < Date.now() || !same(q.get("sig")!, photoKey(photoId, q.get("until") ?? ""))) throw notFound();
    const [f] = await (await getDb()).system((tx) => tx.query<{ bytes: Uint8Array }>("select bytes from content_photos where id = $1 and removed_at is null", [photoId]));
    if (!f) throw notFound();
    return new Response(new Uint8Array(f.bytes), { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  }
  const [p] = await (await getDb()).system((tx) => tx.query<{ bytes: Uint8Array }>(
    "select p.bytes from content_photos p join content_items c on c.tenant_id = p.tenant_id and c.live->>'photoId' = p.id::text join tenants t on t.id = p.tenant_id where p.id = $1 and t.status <> 'suspended' and t.modules->>'website' = 'true' and t.modules->>'content' = 'true' and t.modules->>(case c.kind when 'area' then 'content_areas' else 'content_articles' end) = 'true' limit 1", [photoId]));
  if (!p) throw notFound();
  return new Response(new Uint8Array(p.bytes), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
}
