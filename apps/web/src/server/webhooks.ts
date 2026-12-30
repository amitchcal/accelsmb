import { customerText, isYes, missedCallSchema, voiceBookSchema, voiceMenuSchema, voiceOrderSchema, voiceStatusSchema, type Locale } from "@accelsmb/core";
import { basketUrl, matchItems } from "./basket";
import { book, bookingChoices, slots } from "./bookings";
import { bolnaEvent, missedCall } from "./calls";
import { addTemplate, deliver, receive, saveLead } from "./chat";
import { getDb } from "./db";
import { HttpError, forbidden } from "./errors";
import { runJobs } from "./jobs";
import { businessFacts } from "./knowledge";
import { isLocal } from "./llm";
import { confirmByReply, orderNews } from "./orders";
import { bot } from "./usage";
import { parseEvents, same, signatureOk } from "./whatsapp";

/** Compares a shared secret from a header. An unset secret refuses everybody. */
function requireSecret(req: Request, name: "VOICE_WEBHOOK_SECRET" | "JOBS_SECRET") {
  const want = process.env[name], got = req.headers.get("x-accelsmb-secret");
  if (!want || !got || !same(want, got)) throw forbidden();
}
const json = async (req: Request) => { try { return (await req.json()) as unknown; } catch { throw new HttpError(400, "invalid", "This is not JSON"); } };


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
    const { items, unknown } = await matchItems(tx, t.id, v.data.items); // the agent is told what was not found and can ask again
    if (!items.length) return { unknown, send: null };
    const lead = await saveLead(tx, t.id, { phone: v.data.from, source: "voice" });
    return { unknown, send: await addTemplate(tx, t.id, lead.id, "accelsmb_order_link", [t.name, basketUrl(t, items, "voice")]) };
  });
  if (out.send) await deliver(t.id, out.send);
  return { linkSent: !!out.send, notFound: out.unknown };
}
/** "Where is my order?" on a call. The answer depends only on the number that is calling. */
export async function voiceStatus(req: Request) {
  requireSecret(req, "VOICE_WEBHOOK_SECRET");
  const v = voiceStatusSchema.safeParse(await json(req)), t = v.success ? await byVoiceNumber(v.data.to) : undefined;
  if (!v.success || !t) throw new HttpError(404, "not_found", "No business uses that number");
  const o = await orderNews(t.id, v.data.from);
  return o ? { found: true, orderNumber: o.number, status: customerText("en", `cs_${o.status}`), expectedAt: o.etaAt, rider: o.rider } : { found: false };
}
/** A caller's booking. When the time is gone, the agent gets the free ones to offer. */
export async function voiceBook(req: Request) {
  requireSecret(req, "VOICE_WEBHOOK_SECRET");
  const v = voiceBookSchema.safeParse(await json(req));
  if (!v.success) throw new HttpError(400, "invalid", v.error.issues[0]!.message);
  const b = v.data, t = await byVoiceNumber(b.to);
  if (!t) throw new HttpError(404, "not_found", "No business uses that number");
  const all = await bookingChoices(t.id), wanted = b.with.toLowerCase().trim(), near = wanted ? all.filter((r) => r.name.toLowerCase().includes(wanted)) : all, r = near[0];
  if (!r) return { booked: false, choices: all.map((x) => x.name) };
  try {
    await book(t.id, { resourceId: r.id, day: b.day, time: r.kind === "queue" ? null : b.time, itemId: null, party: 1, waitlist: false, name: b.name || "Caller", phone: b.from, address: "", note: "", consent: false }, "voice");
    return { booked: true, with: r.name };
  } catch (e) { if (!(e instanceof HttpError)) throw e; return { booked: false, reason: e.message, freeTimes: (await slots(t.id, r.id, b.day)).slots.slice(0, 6) }; }
}
/** Practice copies may ask for another time with ?at=, to try reminders and reports without waiting. A live site always uses the real time. */
export const jobsNow = (req: Request) => {
  requireSecret(req, "JOBS_SECRET");
  const at = isLocal() ? new URL(req.url).searchParams.get("at") : null, when = at ? new Date(at) : new Date();
  if (Number.isNaN(when.getTime())) throw new HttpError(400, "invalid", "This is not a time");
  return runJobs(when);
};
