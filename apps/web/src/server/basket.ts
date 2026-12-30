import type { Tx } from "@accelsmb/db";
import { siteUrl } from "./site-url";

/** A link that opens the order page with the basket filled in. Prices are worked out there, never carried in the link. */
export const basketUrl = (t: { slug: string; domain: string | null }, items: { id: string; qty: number }[], from: "whatsapp" | "voice") => `${siteUrl(t)}/order?from=${from}&items=${items.map((i) => `${i.id}:${i.qty}`).join(",")}`;

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
/** Finds spoken or written names in the client's own list. Only a name that means exactly one item is taken; the rest are named back. */
export async function matchItems(tx: Tx, tenantId: string, wanted: { name: string; qty: number }[]): Promise<{ items: { id: string; qty: number }[]; unknown: string[] }> {
  const all = await tx.query<{ id: string; name: string }>("select id, name from catalog_items where tenant_id = $1 and is_active and price_paise > 0", [tenantId]);
  const found = wanted.map((i) => { const k = key(i.name), exact = all.filter((a) => key(a.name) === k), near = exact.length ? exact : all.filter((a) => key(a.name).includes(k)); return { ...i, id: k && near.length === 1 ? near[0]!.id : null }; });
  return { items: found.flatMap((f) => (f.id ? [{ id: f.id, qty: f.qty }] : [])), unknown: found.filter((f) => !f.id).map((f) => f.name) };
}
/** "2 x Aata 5 kg" becomes 2 of "Aata 5 kg"; a line without a number means one. */
export const readList = (text: string) => text.split("\n").map((l) => l.replace(/^[\s\-*•]+/, "").trim()).filter((l) => l && !/unclear/i.test(l)).slice(0, 40).map((l) => {
  const m = /^(\d{1,2})\s*(?:x|×|\*|pcs?|packets?|nos?\.?)?[\s:.,-]+(.+)$/i.exec(l);
  return { name: (m ? m[2]! : l).slice(0, 160), qty: m ? Math.min(50, Math.max(1, Number(m[1]))) : 1 };
});
