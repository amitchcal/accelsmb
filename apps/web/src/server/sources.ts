import { randomInt } from "node:crypto";
import { VISIT_MEDIUMS, classifyVisit, contentOn, isMedium, istDay, type LinkTarget, type Medium, type Principal, type SourceLink, type SourceRow, type linkSchema, type visitSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { as, log, openTenant, tenantOf, type Tenant } from "./common";
import { getDb } from "./db";
import { HttpError, notFound } from "./errors";
import { bot } from "./usage";

const COOKIE = "accelsmb_src";
const letters = "abcdefghjkmnpqrstuvwxyz23456789"; // without the ones people misread
export const shortCode = (n: number, from = letters) => Array.from({ length: n }, () => from[randomInt(from.length)]).join("");
export const linkUrl = (t: { url: string }, code: string) => `${t.url}/go/${code}`;

const LINK = `k.id, k.code, k.label, k.medium, k.target, k.message, k.visits, k.is_active as "isActive", (select count(*)::int from leads_crm l where l.link_id = k.id) as leads`;
export const listLinks = (who: Principal, id: string): Promise<SourceLink[]> => as(who, async (tx) => {
  const t = await tenantOf(tx, id);
  return (await tx.query<Omit<SourceLink, "url">>(`select ${LINK} from source_links k where k.tenant_id = $1 and k.content_id is null order by k.is_active desc, k.created_at desc`, [id])).map((k) => ({ ...k, url: linkUrl(t, k.code) }));
});
export const createLink = (who: Principal, id: string, v: z.output<typeof linkSchema>) => as(who, async (tx) => {
  const t = await tenantOf(tx, id);
  if (v.target === "whatsapp" && !t.profile.whatsapp) throw new HttpError(400, "invalid", "Add the WhatsApp number to the business profile first");
  const [k] = await tx.query<{ id: string }>("insert into source_links (tenant_id, code, label, medium, target, message) values ($1,$2,$3,$4,$5,$6) returning id", [id, shortCode(6), v.label, v.medium, v.target, v.message]);
  await log(tx, who, id, "link.created", { label: v.label, medium: v.medium });
  return { id: k!.id };
});
export const setLink = (who: Principal, id: string, linkId: string, on: boolean) => as(who, async (tx) => { if (!(await tx.query("update source_links set is_active = $3 where tenant_id = $1 and id = $2 returning id", [id, linkId, on])).length) throw notFound(); });

const PATH: Record<Exclude<LinkTarget, "whatsapp">, string> = { site: "", order: "/order", book: "/book", club: "/club", estimate: "/estimate" };
const cookie = (name: string, value: string) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`;
/** One for each client, because several clients can share our own address. Holds "piece~s": the first piece, and "s" when a search brought them. */
const firstName = (siteId: string) => `accelsmb_first_${siteId.slice(0, 8)}`;
export const firstOf = (req: Request, siteId: string) => new RegExp(`(?:^|;\\s*)${firstName(siteId)}=([0-9a-f-]{0,36}~s?)(?:;|$)`).exec(req.headers.get("cookie") ?? "")?.[1] ?? "";
const countVisit = (tx: Tx, id: string, piece: string) => tx.query("insert into content_visits (tenant_id, content_id, day, visits) values ($1,$2,$3,1) on conflict (tenant_id, content_id, day) do update set visits = least(content_visits.visits + 1, 20000)", [id, piece, istDay()]);
/** Someone opened a printed code or a shared link: count it, remember the source for 30 days, and send them on. */
export async function follow(siteId: string, base: string, code: string, first = ""): Promise<{ to: string; cookies: string[] } | null> {
  if (!/^[a-z0-9]{4,16}$/.test(code)) return null;
  return as(bot(siteId), async (tx) => {
    const t = await openTenant(tx, siteId);
    const [k] = await tx.query<{ target: LinkTarget; message: string; piece: string | null }>("update source_links set visits = visits + 1 where tenant_id = $1 and code = $2 and is_active returning target, message, content_id as piece", [siteId, code]);
    if (!k) return null;
    const [p] = k.piece ? await tx.query<{ kind: string; slug: string }>("select kind, slug from content_items where tenant_id = $1 and id = $2 and live is not null", [siteId, k.piece]) : [];
    if (k.piece && !p) await countVisit(tx, siteId, k.piece); // a page counts its own visits when it opens
    const to = p ? `${base}/${p.kind === "area" ? "areas" : "articles"}/${p.slug}` : k.target === "whatsapp" ? whatsappLink(t, `${k.message || "Hello"} [${code}]`) : `${base}${PATH[k.target]}` || "/";
    return { to, cookies: [cookie(COOKIE, code), ...(k.piece && !first ? [cookie(firstName(siteId), `${k.piece}~`)] : [])] };
  });
}
export const whatsappLink = (t: Pick<Tenant, "profile">, text: string) => `https://wa.me/${t.profile.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
const linkOf = (req: Request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([a-z0-9]{4,16}|m-[a-z]{2,8})(?:;|$)`).exec(req.headers.get("cookie") ?? "")?.[1] ?? null;
/** "code~piece~s": the shared link they last followed (or "m-search": how they arrived when there was none), the first piece they saw, and whether a search led there. Any part may be empty. */
export const sourceOf = (req: Request): string | null => { const link = linkOf(req), site = /\/site\/([0-9a-f-]{36})\//.exec(req.url)?.[1], first = site ? firstOf(req, site) : ""; return link || first ? `${link ?? ""}~${first}` : null; };
/** A chat opened from a tagged WhatsApp link carries its code in square brackets. */
export const codeInText = (text: string) => /\[([a-z0-9]{4,16})\]\s*$/.exec(text)?.[1] ?? null;

const USUAL: Record<string, Medium> = { website: "website", order: "website", call: "phone", voice: "phone", manual: "walkin", booking: "website", estimate: "website", referral: "referral", meta_ads: "ads", instagram: "social", justdial: "other", indiamart: "other" };
/** Notes where a person came from, once. The first source is kept: a later visit does not rewrite it. */
export async function attribute(tx: Tx, tenantId: string, leadId: string, source: string, from: string | null | undefined): Promise<void> {
  const [code, first, search] = (from ?? "").split("~"), kind = code?.startsWith("m-") ? code.slice(2) : null, seen = isMedium(kind) ? kind : null;
  const [k] = code && !kind ? await tx.query<{ id: string; medium: Medium; piece: string | null }>("select id, medium, content_id as piece from source_links where tenant_id = $1 and code = $2", [tenantId, code]) : [];
  await tx.query("update leads_crm set medium = $3, link_id = $4 where tenant_id = $1 and id = $2 and (medium is null or (link_id is null and $4::uuid is not null and created_at > now() - interval '10 minutes'))", [tenantId, leadId, k?.medium ?? seen ?? (search && USUAL[source] === "website" ? "search" : USUAL[source]) ?? "other", k?.id ?? null]);
  // Only for someone new. A regular customer who reads an article was not brought by it.
  const piece = first || k?.piece;
  if (piece) await tx.query("update leads_crm l set first_piece_id = c.id from content_items c where l.tenant_id = $1 and l.id = $2 and l.first_piece_id is null and l.created_at > now() - interval '10 minutes' and c.tenant_id = $1 and c.id::text = $3", [tenantId, leadId, piece]);
}

/** Which source brought people, and how much they went on to spend (ANA-04). */
export const sourceReport = (who: Principal, id: string, days: number): Promise<SourceRow[]> => as(who, async (tx) => {
  const rows = await tx.query<{ medium: Medium; leads: number; customers: number; orders: number; sales: string; visits: number }>(
    `with l as (select id, coalesce(medium, 'other') as medium from leads_crm where tenant_id = $1 and created_at > now() - make_interval(days => $2)),
       o as (select coalesce(l.medium, 'other') as medium, o.lead_id, o.total_paise from orders o left join leads_crm l on l.id = o.lead_id where o.tenant_id = $1 and o.status = 'DELIVERED' and o.created_at > now() - make_interval(days => $2)
             union all select coalesce(l.medium, 'other'), b.lead_id, b.total_paise from bills b left join leads_crm l on l.id = b.lead_id where b.tenant_id = $1 and b.kind = 'invoice' and b.status = 'paid' and b.paid_at > now() - make_interval(days => $2)),
       m as (select medium from l union select medium from o union select medium from source_links where tenant_id = $1)
     select m.medium, (select count(*)::int from l where l.medium = m.medium) as leads, (select count(distinct lead_id)::int from o where o.medium = m.medium) as customers, (select count(*)::int from o where o.medium = m.medium) as orders,
       (select coalesce(sum(total_paise), 0) from o where o.medium = m.medium) as sales, (select coalesce(sum(visits), 0)::int from source_links k where k.tenant_id = $1 and k.medium = m.medium) as visits from m order by 5 desc, 2 desc`, [id, days]);
  return rows.map(({ sales, ...r }) => ({ ...r, salesPaise: Number(sales) }));
});
export async function linkQr(who: Principal, id: string, linkId: string): Promise<Response> {
  const k = (await listLinks(who, id)).find((x) => x.id === linkId);
  if (!k) throw notFound();
  const { default: QR } = await import("qrcode");
  return new Response(await QR.toString(k.url, { type: "svg", errorCorrectionLevel: "Q", margin: 2 }), { headers: { "content-type": "image/svg+xml", "cache-control": "private, max-age=3600", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'" } });
}
const ROBOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|python|axios|node/i;
/** Counts a visit by the kind of place it came from, and reads of articles and area pages (ORG-09). Nothing about the visitor is stored; the browser only remembers for 30 days how they arrived and which page was first. */
export async function visit(siteId: string, v: z.output<typeof visitSchema>, req: Request): Promise<Response> {
  const headers = new Headers({ "cache-control": "no-store" }), quiet = () => Response.json({ ok: true }, { headers });
  if (ROBOT.test(req.headers.get("user-agent") ?? "")) return quiet();
  const page = /\/(articles|areas)\/([a-z0-9-]{1,80})\/?$/.exec(v.path), counted = v.again || /(?:^|;\s*)accelsmb_in=1/.test(req.headers.get("cookie") ?? "");
  const medium = counted ? null : classifyVisit(v, (req.headers.get("host") ?? "").split(":")[0]!.toLowerCase());
  const piece = await as(bot(siteId), async (tx) => {
    const t = await openTenant(tx, siteId);
    // The daily ceiling keeps someone with a script from filling the records with nonsense numbers.
    if (medium && VISIT_MEDIUMS.includes(medium)) await tx.query("insert into site_visits (tenant_id, day, medium, visits) values ($1,$2,$3,1) on conflict (tenant_id, day, medium) do update set visits = least(site_visits.visits + 1, 20000)", [siteId, istDay(), medium]);
    if (!page || !contentOn(t, page[1] === "areas" ? "content_areas" : "content_articles")) return null;
    const [c] = await tx.query<{ id: string }>("select id from content_items where tenant_id = $1 and kind = $2 and slug = $3 and live is not null", [siteId, page[1] === "areas" ? "area" : "article", page[2]]);
    if (c) await countVisit(tx, siteId, c.id);
    return c?.id ?? null;
  });
  if (medium && medium !== "other" && !linkOf(req)) headers.append("set-cookie", cookie(COOKIE, `m-${medium}`));
  if (!v.again && !firstOf(req, siteId)) headers.append("set-cookie", cookie(firstName(siteId), `${piece ?? ""}~${medium === "search" ? "s" : ""}`));
  return quiet();
}
export const siteIdFor = async (slug: string) => (await (await getDb()).system((tx) => tx.query<{ id: string }>("select id from tenants where slug = $1 and status <> 'suspended'", [slug])))[0]?.id ?? null;
