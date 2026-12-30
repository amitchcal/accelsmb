import { DAYS, clock, dayName, ESTIMATE_FEATURES, formatPaise, profileSchema, translate, type BusinessProfile, type FeatureChanges, type ItemAttributes, type ModuleFlags, type Vertical } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { getDb } from "./db";
import type { Llm } from "./llm";
import { siteUrl } from "./site-url";
import { withSwitches } from "./switches";
import { IN_STOCK, bot } from "./usage";

export function hoursLines(p: BusinessProfile): string[] {
  return DAYS.flatMap((d) => { const h = p.hours[d]; return h === undefined ? [] : [`${dayName("en", d)}: ${h ? `${clock(h.open)} to ${clock(h.close)}` : "closed"}`]; });
}

/** Everything the chatbot and voice agent may say about a business, taken from what the agency and owner entered. */
export async function businessFacts(tx: Tx, tenantId: string): Promise<{ source: string; content: string }[]> {
  const [t] = await tx.query<{ name: string; vertical: Vertical; website: boolean; profile: unknown; slug: string; domain: string | null; modules: ModuleFlags; changes: FeatureChanges; ordering: boolean }>("select name, vertical, modules, features as changes, modules->>'website' = 'true' as website, profile, slug, custom_domain as domain, modules->>'ordering' = 'true' and modules->>'website' = 'true' as ordering from tenants where id = $1", [tenantId]);
  const p = profileSchema.parse(t!.profile);
  const { features } = withSwitches(t!), BOOKED = ["bookings", "queue", "tables", "home_visits", "trials"] as const;
  const contact = [`Business name: ${t!.name}`, p.about && `About: ${p.about}`, (p.address || p.city) && `Address, location: ${[p.address, p.city].filter(Boolean).join(", ")}`, p.areas.length && `Areas served, neighbourhoods: ${p.areas.join(", ")}`, p.phone && `Phone: ${p.phone}`, p.email && `Email: ${p.email}`, p.mapsUrl && `Directions, map, how to reach: ${p.mapsUrl}`, features.includes("products") && p.registrations.length && `Registration, licence: ${p.registrations.map((r) => `${translate("en", `rk_${r.kind}`)}: ${r.number}`).join("; ")}`].filter(Boolean).join("\n");
  const hours = hoursLines(p);
  const items = await tx.query<{ name: string; category: string; description: string; price: string; out: boolean; attributes: ItemAttributes }>(
    `select c.name, c.category, c.description, c.attributes, c.price_paise as price, not ${IN_STOCK} as out
     from catalog_items c where c.tenant_id = $1 and c.is_active order by c.category, c.name, c.id`, [tenantId]);
  const lines = items.map((i) => ({ c: i.category, l: `${i.name}: ${i.attributes.options?.length ? i.attributes.options.map((o) => `${o.label} ${formatPaise(o.pricePaise)}`).join(", ") : Number(i.price) ? formatPaise(Number(i.price)) : features.includes("products") ? "ask the team" : "ask the team for the price"}${i.out ? ", not available today" : ""}${i.description ? `. ${i.description}` : ""}` }));
  const groups = [...Map.groupBy(lines, (x) => x.c)].flatMap(([c, list]) => Array.from({ length: Math.ceil(list.length / 20) }, (_, n) => `${c}, ${features.includes("products") ? "products we deal in" : "price list"}:\n${list.slice(n * 20, n * 20 + 20).map((x) => x.l).join("\n")}`));
  const faqs = await tx.query<{ question: string; answer: string }>("select question, answer from faqs where tenant_id = $1 order by position, id", [tenantId]);
  const books = t!.website ? await tx.query<{ name: string }>("select name from resources where tenant_id = $1 and is_active order by name", [tenantId]) : [];
  const quotes = t!.website && ESTIMATE_FEATURES.filter((f) => features.includes(f));
  return [
    ...(books.length ? [{ source: "booking", content: `Booking, appointment, reserve, slot, visit time: choose a free time at ${siteUrl(t!)}/book. Can be booked: ${books.map((b) => b.name).join(", ")}` }] : []),
    ...(quotes && quotes.length ? [{ source: "estimate", content: `Estimate, quotation, bulk or special order (${quotes.join(", ")}): ask for one at ${siteUrl(t!)}/estimate` }] : []),
    { source: "profile", content: contact }, ...(hours.length ? [{ source: "hours", content: `Opening hours, timings:\n${hours.join("\n")}` }] : []),
    ...(t!.ordering ? [{ source: "ordering", content: `How to order, place an order, buy, delivery, pickup: order online at ${siteUrl(t!)}/order` }] : []),
    ...groups.map((content) => ({ source: "catalog", content })), ...faqs.map((f) => ({ source: "faq", content: `Question: ${f.question}\nAnswer: ${f.answer}` })),
  ];
}

/** Brings the search index up to date, then returns the facts closest to the question. Only changed facts are sent to the AI again. */
export async function findFacts(tenantId: string, question: string, llm: Llm): Promise<string[]> {
  const db = await getDb(), who = bot(tenantId);
  const { facts, stored } = await db.as(who, async (tx) => ({
    facts: await businessFacts(tx, tenantId), stored: await tx.query<{ id: string; content: string; model: string }>("select id, content, model from knowledge_chunks where tenant_id = $1", [tenantId]),
  }));
  const wanted = new Map(facts.map((f) => [f.content, f]));
  const stale = stored.filter((s) => s.model !== llm.embedder || !wanted.delete(s.content)).map((s) => s.id);
  const fresh = [...wanted.values()];
  const [vectors, [q]] = await Promise.all([fresh.length ? llm.embed(fresh.map((f) => f.content), "document") : [], llm.embed([question], "query")]);
  return db.as(who, async (tx) => {
    if (stale.length) await tx.query("delete from knowledge_chunks where tenant_id = $1 and id = any($2::uuid[])", [tenantId, stale]);
    for (const [i, f] of fresh.entries()) await tx.query("insert into knowledge_chunks (tenant_id, source, content, embedding, model) values ($1,$2,$3,$4::vector,$5)", [tenantId, f.source, f.content, JSON.stringify(vectors[i]), llm.embedder]);
    // Contact details and hours always go along: they are short and asked about most.
    const near = await tx.query<{ content: string }>("select content from knowledge_chunks where tenant_id = $1 and model = $2 and source not in ('profile','hours') order by embedding <=> $3::vector limit 6", [tenantId, llm.embedder, JSON.stringify(q)]);
    return [...new Set([...facts.filter((f) => f.source === "profile" || f.source === "hours").map((f) => f.content), ...near.map((n) => n.content)])];
  });
}
