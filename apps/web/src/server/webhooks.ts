import { customerText, isYes, missedCallSchema, voiceMenuSchema, voiceOrderSchema, type Locale } from "@accelsmb/core";
import { bolnaEvent, missedCall } from "./calls";
import { addTemplate, deliver, receive, saveLead } from "./chat";
import { getDb } from "./db";
import { HttpError, forbidden } from "./errors";
import { runJobs } from "./jobs";
import { businessFacts } from "./knowledge";
import { confirmByReply } from "./orders";
import { siteUrl } from "./site-url";
import { bot } from "./usage";
import { parseEvents, same, signatureOk } from "./whatsapp";

/** Compares a shared secret from a header. An unset secret refuses everybody. */
function requireSecret(req: Request, name: "VOICE_WEBHOOK_SECRET" | "JOBS_SECRET") {
  const want = process.env[name], got = req.headers.get("x-accelsmb-secret");
  if (!want || !got || !same(want, got)) throw forbidden();
}
const json = async (req: Request) => { try { return (await req.json()) as unknown; } catch { throw new HttpError(400, "invalid", "This is not JSON"); } };

/** A link that opens the order page with the basket filled in. Prices are worked out there, never carried in the link. */
export const basketUrl = (t: { slug: string; domain: string | null }, items: { id: string; qty: number }[], from: "whatsapp" | "voice") => `${siteUrl(t)}/order?from=${from}&items=${items.map((i) => `${i.id}:${i.qty}`).join(",")}`;

/** Meta checks the address once, when it is entered in their settings. */
export function whatsappVerify(req: Request): Response {
  const q = new URL(req.url).searchParams, want = process.env.META_VERIFY_TOKEN;
  if (!want || q.get("hub.mode") !== "subscribe" || !same(q.get("hub.verify_token") ?? "", want)) throw forbidden();
  return new Response(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
}
export async function whatsappEvents(req: Request): Promise<void> {
  const raw = await req.text();
  if (!signatureOk(raw, req.headers.get("x-hub-signature-256"))) throw forbidden();
  const db = await getDb();
  const log = (id: string, tenantId: string, error: string | null) => db.system((tx) => tx.query("insert into processed_webhooks (provider, event_id, tenant_id, ok, error) values ('whatsapp',$1,$2,$3,$4) on conflict do nothing", [error ? `${id}:error:${Date.now()}` : id, tenantId, !error, error]));
  let failed = false;
  for (const e of parseEvents(JSON.parse(raw) as never)) {
    const [t] = await db.system((tx) => tx.query<{ id: string; slug: string; domain: string | null; locale: Locale; ordering: boolean }>("update tenants set whatsapp_status = 'connected' where whatsapp_phone_number_id = $1 and status <> 'suspended' returning id, slug, custom_domain as domain, default_locale as locale, modules->>'ordering' = 'true' as ordering", [e.numberId]));
    if (!t) continue;
    for (const m of e.messages) try {
      const basket = t.ordering ? m.basket.filter((b) => /^[0-9a-f-]{36}$/i.test(b.id)) : [];
      const autoReply = basket.length ? `${customerText(t.locale, "finishOrder")} ${basketUrl(t, basket, "whatsapp")}` : t.ordering && m.kind === "text" && isYes(m.text) && (await confirmByReply(t.id, m.from)) ? customerText(t.locale, "orderConfirmed") : null;
      await receive(t.id, { autoReply, channel: "whatsapp", externalId: m.from, name: m.name, text: m.text, kind: m.kind, mediaId: m.mediaId, providerId: m.id });
      await log(m.id, t.id, null);
    } catch (err) { console.error("WhatsApp message failed", err); failed = true; await log(m.id, t.id, "The message could not be stored"); }
    // States can arrive out of order; a message never goes back from "read" to "delivered".
    for (const s of e.statuses) await db.as(bot(t.id), (tx) => tx.query(
      `update messages set status = $3, error = $4 where tenant_id = $1 and provider_id = $2 and author <> 'customer' and array_position(array['sending','sent','delivered','read','failed'], status) < array_position(array['sending','sent','delivered','read','failed'], $3::text)`, [t.id, s.id, s.status, s.error]));
  }
  if (failed) throw new HttpError(500, "error", "Some messages were not stored"); // Meta then sends the event again; stored ones are skipped
}
export async function voiceEvent(req: Request): Promise<void> { requireSecret(req, "VOICE_WEBHOOK_SECRET"); await bolnaEvent((await json(req)) as never); }
export async function missedCallEvent(req: Request): Promise<void> {
  requireSecret(req, "VOICE_WEBHOOK_SECRET");
  const v = missedCallSchema.safeParse(await json(req));
  if (!v.success) throw new HttpError(400, "invalid", v.error.issues[0]!.message);
  await missedCall(v.data);
}
const byVoiceNumber = async (to: string) => (await (await getDb()).system((tx) => tx.query<{ id: string; name: string; slug: string; domain: string | null; ordering: boolean }>("select id, name, slug, custom_domain as domain, modules->>'ordering' = 'true' as ordering from tenants where voice_number = $1 and status <> 'suspended'", [to])))[0];
/** The voice agent asks for today's facts during a call, so an item switched off a second ago is not offered. */
export async function voiceMenu(req: Request) {
  requireSecret(req, "VOICE_WEBHOOK_SECRET");
  const v = voiceMenuSchema.safeParse(await json(req)), t = v.success ? await byVoiceNumber(v.data.to) : undefined;
  if (!t) throw new HttpError(404, "not_found", "No business uses that number");
  return { facts: (await (await getDb()).as(bot(t.id), (tx) => businessFacts(tx, t.id))).map((f) => f.content).join("\n\n") };
}
/** A caller's basket. They finish it, with address and payment, from the link sent to their WhatsApp. */
export async function voiceOrder(req: Request) {
  requireSecret(req, "VOICE_WEBHOOK_SECRET");
  const v = voiceOrderSchema.safeParse(await json(req));
  if (!v.success) throw new HttpError(400, "invalid", v.error.issues[0]!.message);
  const t = await byVoiceNumber(v.data.to);
  if (!t?.ordering) throw new HttpError(404, "not_found", "No business takes orders on that number");
  const out = await (await getDb()).as(bot(t.id), async (tx) => {
    const all = await tx.query<{ id: string; name: string }>("select id, name from catalog_items where tenant_id = $1 and is_active and price_paise > 0", [t.id]);
    const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
    // Only a name that means exactly one item is taken; the agent is told about the rest and can ask again.
    const found = v.data.items.map((i) => { const k = key(i.name), exact = all.filter((a) => key(a.name) === k), near = exact.length ? exact : all.filter((a) => key(a.name).includes(k)); return { ...i, id: k && near.length === 1 ? near[0]!.id : null }; });
    const items = found.flatMap((f) => (f.id ? [{ id: f.id, qty: f.qty }] : [])), unknown = found.filter((f) => !f.id).map((f) => f.name);
    if (!items.length) return { unknown, send: null };
    const lead = await saveLead(tx, t.id, { phone: v.data.from, source: "voice" });
    return { unknown, send: await addTemplate(tx, t.id, lead.id, "accelsmb_order_link", [t.name, basketUrl(t, items, "voice")]) };
  });
  if (out.send) await deliver(t.id, out.send);
  return { linkSent: !!out.send, notFound: out.unknown };
}
export const jobsNow = (req: Request) => { requireSecret(req, "JOBS_SECRET"); return runJobs(); };
