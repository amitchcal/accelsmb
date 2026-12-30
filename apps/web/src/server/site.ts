import { createHash } from "node:crypto";
import { brandSchema, profileSchema, type Brand, type BusinessProfile, type ChatMessage, type Faq, type Feature, type FeatureChanges, type ItemAttributes, type Locale, type MediaItem, type ModuleFlags, type Vertical, type VisitorChat, type faqsSchema, type mediaSchema, type rateSchema, type chatContactSchema } from "@accelsmb/core";
import type { Principal } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { inBackground, planFollowups, receive, saveLead } from "./chat";
import { getDb } from "./db";
import { HttpError, notFound } from "./errors";
import { businessFacts } from "./knowledge";
import { withSwitches } from "./switches";
import { IN_STOCK, bot } from "./usage";

export interface SiteItem { id: string; name: string; category: string; description: string; pricePaise: number; inStock: boolean; attributes: ItemAttributes }
export interface Site { id: string; slug: string; name: string; domain: string | null; vertical: Vertical; locale: Locale; modules: ModuleFlags; features: Feature[]; profile: BusinessProfile; brand: Brand; items: SiteItem[]; faqs: Faq[]; media: MediaItem[]; updatedAt: string }

/** The proxy turns a visit to a client's own domain into "d~that.domain"; otherwise the key is the client's short name. */
export async function getSite(key: string): Promise<Site | null> {
  const domain = key.startsWith("d~") ? key.slice(2).toLowerCase() : null;
  if (!domain && !/^[a-z0-9-]{2,40}$/.test(key)) return null;
  const db = await getDb();
  const [t] = await db.system((tx) => tx.query<{ id: string }>(`select id from tenants where ${domain ? "custom_domain" : "slug"} = $1 and status <> 'suspended' and modules->>'website' = 'true'`, [domain ?? key]));
  if (!t) return null;
  return db.as(bot(t.id), async (tx) => {
    const [s] = await tx.query<Omit<Site, "items" | "faqs" | "media" | "updatedAt" | "features"> & { updated: Date; changes: FeatureChanges }>(
      `select id, slug, name, custom_domain as domain, vertical, default_locale as locale, modules, features as changes, profile, brand,
         greatest(updated_at, (select max(updated_at) from catalog_items where tenant_id = $1), (select max(created_at) from faqs where tenant_id = $1)) as updated from tenants where id = $1`, [t.id]);
    const { updated, ...rest } = withSwitches(s!);
    return {
      ...rest, profile: profileSchema.parse(s!.profile), brand: brandSchema.parse(s!.brand), updatedAt: new Date(updated).toISOString(),
      items: (await tx.query<Omit<SiteItem, "pricePaise"> & { price: string }>(
        `select c.id, c.name, c.category, c.description, c.price_paise as price, c.attributes, ${IN_STOCK} as "inStock"
         from catalog_items c where c.tenant_id = $1 and c.is_active order by c.category, c.name, c.id`, [t.id])).map(({ price, ...i }) => ({ ...i, pricePaise: Number(price) })),
      faqs: await listFaqs(tx, t.id), media: await listMedia(tx, t.id),
    };
  });
}
export const listFaqs = (tx: Tx, id: string) => tx.query<Faq>("select question, answer from faqs where tenant_id = $1 order by position, id", [id]);
export const listMedia = (tx: Tx, id: string) => tx.query<MediaItem>("select id, kind, alt, width, height from media where tenant_id = $1 order by kind desc, created_at", [id]);

// ---- What the agency edits
const as = async <T>(who: Principal, fn: (tx: Tx) => Promise<T>) => (await getDb()).as(who, fn);
export const siteContent = (who: Principal, id: string) => as(who, async (tx) => ({ faqs: await listFaqs(tx, id), media: await listMedia(tx, id) }));
export const saveBrand = (who: Principal, id: string, v: Brand) => as(who, async (tx) => {
  if (!(await tx.query("update tenants set brand = $2, updated_at = now() where id = $1 returning id", [id, JSON.stringify(v)])).length) throw notFound();
});
export const saveFaqs = (who: Principal, id: string, v: z.output<typeof faqsSchema>) => as(who, async (tx) => {
  await tx.query("delete from faqs where tenant_id = $1", [id]);
  for (const [i, f] of v.faqs.entries()) await tx.query("insert into faqs (tenant_id, question, answer, position) values ($1,$2,$3,$4)", [id, f.question, f.answer, i]);
});
/** Shrinks any phone photo to a small WebP and drops hidden details such as where it was taken. */
export async function addMedia(who: Principal, id: string, v: z.output<typeof mediaSchema>) {
  const { default: sharp } = await import("sharp");
  const out = await sharp(Buffer.from(v.data, "base64"), { limitInputPixels: 60_000_000 }).rotate().resize({ width: v.kind === "hero" ? 1600 : 1000, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 74 }).toBuffer({ resolveWithObject: true })
    .catch(() => { throw new HttpError(400, "invalid", "That file is not a picture we can read. Use JPG, PNG or WebP."); });
  return as(who, async (tx) => {
    if (v.kind === "hero") await tx.query("delete from media where tenant_id = $1 and kind = 'hero'", [id]);
    else if ((await tx.query("select 1 from media where tenant_id = $1 and kind = 'gallery'", [id])).length >= 12) throw new HttpError(400, "invalid", "A website can show 12 photos. Remove one first.");
    const [m] = await tx.query<{ id: string }>("insert into media (tenant_id, kind, alt, width, height, bytes) values ($1,$2,$3,$4,$5,$6) returning id", [id, v.kind, v.alt, out.info.width, out.info.height, out.data]);
    return { id: m!.id };
  });
}
export const removeMedia = (who: Principal, id: string, mediaId: string) => as(who, async (tx) => { if (!(await tx.query("delete from media where tenant_id = $1 and id = $2 returning id", [id, mediaId])).length) throw notFound(); });
export async function mediaFile(id: string): Promise<Response> {
  const [m] = await (await getDb()).system((tx) => tx.query<{ bytes: Uint8Array }>("select m.bytes from media m join tenants t on t.id = m.tenant_id where m.id = $1 and t.status <> 'suspended'", [id]));
  if (!m) throw notFound();
  return new Response(new Uint8Array(m.bytes), { headers: { "content-type": "image/webp", "cache-control": "public, max-age=31536000, immutable" } });
}

/** Text to paste into the Bolna agent, so calls are answered from the same facts as the chat. */
export const voiceScript = (who: Principal, id: string) => as(who, async (tx) => {
  const facts = await businessFacts(tx, id), [t] = await tx.query<{ name: string }>("select name from tenants where id = $1", [id]);
  return `You answer the phone for ${t!.name}. Speak in short, friendly sentences, in the caller's language: Bengali, Hindi, English or a mix.\nSay early that you are an AI assistant.\nAnswer only from the facts below. If the answer is not there, or the caller is upset or asks for a person, take their name and what they need, and say the team will call back.\nNever invent a price, time or offer. Never ask for card, bank or OTP details. Give no medical, legal or financial advice.\n\nFACTS\n\n${facts.map((f) => f.content).join("\n\n")}`;
});

// ---- What a website visitor may do. A visitor is known only by the random key in their own browser.
const keyOf = (visitor: string) => createHash("sha256").update(visitor).digest("hex");
async function openSite(id: string, module: "chatbot" | "reviews" | "crm") {
  const [t] = await (await getDb()).system((tx) => tx.query("select 1 from tenants where id = $1 and status <> 'suspended' and modules->>'website' = 'true' and modules->>$2 = 'true'", [id, module]));
  if (!t) throw notFound();
}
const tooMany = () => new HttpError(429, "rate_limited", "Please wait a minute before sending more");

export async function visitorChat(id: string, visitor: string): Promise<VisitorChat> {
  await openSite(id, "chatbot");
  return (await getDb()).as(bot(id), async (tx) => {
    const [c] = await tx.query<{ id: string; mode: "ai" | "human"; needsHuman: boolean; waiting: boolean; hasPhone: boolean }>(
      `select id, mode, needs_human as "needsHuman", reply_due_at is not null as waiting, lead_id is not null as "hasPhone" from conversations where tenant_id = $1 and channel = 'web' and external_id = $2`, [id, keyOf(visitor)]);
    if (!c) return { messages: [], mode: "ai", needsHuman: false, waiting: false, hasPhone: false };
    const messages = await tx.query<ChatMessage>(`select id, author, kind, body, status, null as error, created_at as "createdAt" from messages where tenant_id = $1 and conversation_id = $2 order by created_at desc limit 60`, [id, c.id]);
    const { id: _, ...rest } = c;
    return { ...rest, messages: messages.reverse() };
  });
}
export async function visitorSays(id: string, visitor: string, text: string): Promise<VisitorChat> {
  await openSite(id, "chatbot");
  // The website is open to anyone, and every reply can cost money, so one visitor and one site each have a ceiling.
  const [n] = await (await getDb()).as(bot(id), (tx) => tx.query<{ minute: number; day: number; chats: number }>(
    `select (select count(*)::int from messages m join conversations c on c.id = m.conversation_id where c.tenant_id = $1 and c.external_id = $2 and m.author = 'customer' and m.created_at > now() - interval '1 minute') as minute,
       (select count(*)::int from messages m join conversations c on c.id = m.conversation_id where c.tenant_id = $1 and c.channel = 'web' and m.author = 'customer' and m.created_at > now() - interval '1 day') as day,
       (select count(*)::int from conversations where tenant_id = $1 and channel = 'web' and external_id <> $2 and created_at > now() - interval '10 minutes') as chats`, [id, keyOf(visitor)]));
  if (n!.minute >= 8 || n!.day >= 2000 || n!.chats >= 60) throw tooMany();
  await receive(id, { channel: "web", externalId: keyOf(visitor), text });
  return visitorChat(id, visitor);
}
/** Ties the chat to a phone number. If that customer is known already, the chat joins their history; the visitor sees none of it. */
export async function visitorPhone(id: string, v: z.output<typeof chatContactSchema>): Promise<VisitorChat> {
  await openSite(id, "chatbot");
  const lead = await (await getDb()).as(bot(id), async (tx) => {
    const [c] = await tx.query<{ id: string; leadId: string | null }>(`select id, lead_id as "leadId" from conversations where tenant_id = $1 and channel = 'web' and external_id = $2 for update`, [id, keyOf(v.visitor)]);
    if (!c) throw notFound();
    if (c.leadId) return null; // one number per chat
    const l = await saveLead(tx, id, { phone: v.phone, name: v.name, source: "website", consent: v.consent });
    await tx.query("update conversations set lead_id = $3 where tenant_id = $1 and id = $2", [id, c.id, l.id]);
    await planFollowups(tx, id, l.id);
    return l;
  });
  if (lead?.isNew) await inBackground(() => alertBusiness(id, "alertLead", v.name || v.phone, `/app/customers/${lead.id}`));
  return visitorChat(id, v.visitor);
}

/** The customer's rating. 1 to 3 stars opens a private ticket for the team; the Google link is offered to everybody, as Google requires. */
export async function rate(id: string, v: z.output<typeof rateSchema>): Promise<{ ticket: boolean }> {
  await openSite(id, "reviews");
  const ticket = v.rating <= 3;
  const r = await (await getDb()).as(bot(id), async (tx) => {
    const [r] = await tx.query<{ id: string; first: boolean }>(`select id, rated_at is null as first from reviews where tenant_id = $1 and token = $2 and status in ('requested','rated') and (rated_at is null or rated_at > now() - interval '1 day') for update`, [id, v.token]);
    if (!r) throw notFound();
    // Within a day the customer may add words or correct the stars. An open ticket stays open until the team settles it.
    await tx.query(`update reviews set status = 'rated', rating = $3, comment = case when $4 = '' then comment else $4 end, rated_at = coalesce(rated_at, now()), ticket = coalesce(ticket, case when $5::boolean then 'open' end) where tenant_id = $1 and id = $2`, [id, r.id, v.rating, v.comment, ticket]);
    return r;
  });
  if (ticket && (r.first || v.comment)) await inBackground(() => alertBusiness(id, "alertTicket", `${v.rating}/5 ${v.comment}`, "/app/feedback"));
  return { ticket };
}
export async function reviewOpen(id: string, token: string): Promise<boolean> {
  return (await (await getDb()).as(bot(id), (tx) => tx.query("select 1 from reviews where tenant_id = $1 and token = $2 and status in ('requested','rated') and (rated_at is null or rated_at > now() - interval '1 day')", [id, token]))).length > 0;
}
