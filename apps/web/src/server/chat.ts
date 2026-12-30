import { WA_TEMPLATES, asksForAdvice, customerText, detectLocale, followupTimes, isStop, renderTemplate, templateLocale, type FeatureChanges, type Locale, type ModuleFlags, type TemplateName, type Vertical } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { after } from "next/server";
import { alertBusiness } from "./alerts";
import { getDb } from "./db";
import { quickReply, takePicture } from "./chat-extras";
import { stopSequences } from "./email";
import { sendInstagram } from "./incoming";
import { findFacts } from "./knowledge";
import { getLlm, type Turn } from "./llm";
import { attribute, codeInText } from "./sources";
import { withSwitches } from "./switches";
import { COST, bot, recordUsage, recordWhatsApp } from "./usage";
import { fetchMedia, sendWhatsApp, type TemplateRef } from "./whatsapp";

/** Lets the caller get its answer first and does the slow part afterwards. The job runner picks up anything a crash leaves behind. */
export async function inBackground(work: () => Promise<unknown>): Promise<void> {
  const safe = async () => { try { await work(); } catch (e) { console.error("Background work failed", e); } };
  try { after(safe); } catch { await safe(); } // outside a web request there is nothing to wait for
}

/** Finds or creates the person behind a phone number, without overwriting what the staff wrote. */
export async function saveLead(tx: Tx, tenantId: string, v: { phone: string; name?: string; source: string; consent?: boolean; locale?: Locale; /** The code of the printed QR or shared link they came from. */ link?: string | null }): Promise<{ id: string; isNew: boolean }> {
  const [l] = await tx.query<{ id: string; isNew: boolean }>(
    `insert into leads_crm (tenant_id, phone, name, source, whatsapp_consent_at, locale) values ($1,$2,$3,$4, case when $5::boolean then now() end, $6)
     on conflict (tenant_id, phone) where phone is not null do update set last_interaction_at = now(),
       name = case when leads_crm.name = '' then excluded.name else leads_crm.name end,
       locale = coalesce(excluded.locale, leads_crm.locale),
       whatsapp_consent_at = coalesce(leads_crm.whatsapp_consent_at, excluded.whatsapp_consent_at)
     returning id, (xmax = 0) as "isNew"`, [tenantId, v.phone, v.name ?? "", v.source, v.consent ?? false, v.locale ?? null]);
  await attribute(tx, tenantId, l!.id, v.source, v.link);
  return l!;
}

/** Day 1, 3 and 7 messages. Any reply stops them; someone who has had one is never enrolled again. */
export async function planFollowups(tx: Tx, tenantId: string, leadId: string) {
  await tx.query("update followups set status = 'cancelled', reason = 'The customer wrote again' where tenant_id = $1 and lead_id = $2 and status = 'scheduled'", [tenantId, leadId]);
  const [ok] = await tx.query(
    `select 1 from leads_crm l join tenants t on t.id = l.tenant_id where l.tenant_id = $1 and l.id = $2 and l.phone is not null and l.whatsapp_consent_at is not null and not l.opted_out
       and l.stage in ('new','contacted') and t.modules->>'crm' = 'true' and not exists (select 1 from followups f where f.lead_id = l.id and f.status = 'sent')`, [tenantId, leadId]);
  if (!ok) return;
  for (const [i, due] of followupTimes(new Date()).entries())
    await tx.query("insert into followups (tenant_id, lead_id, step, due_at) values ($1,$2,$3,$4) on conflict (lead_id, step) do update set status = 'scheduled', reason = null, due_at = excluded.due_at", [tenantId, leadId, i + 1, due.toISOString()]);
}
export const stopFollowups = (tx: Tx, tenantId: string, leadId: string, reason: string) =>
  tx.query("update followups set status = 'cancelled', reason = $3 where tenant_id = $1 and lead_id = $2 and status = 'scheduled'", [tenantId, leadId, reason]);

export interface Incoming { channel: "whatsapp" | "web" | "instagram"; externalId: string; name?: string; text: string; kind?: "text" | "audio" | "image" | "document" | "other"; mediaId?: string | null; providerId?: string; /** Sent back as it is, in place of an AI answer. */ autoReply?: string | null }

/** Stores a customer's message and starts a reply. A repeated delivery of the same message does nothing. */
export async function receive(tenantId: string, m: Incoming): Promise<string | null> {
  const wa = m.channel === "whatsapp", kind = m.kind ?? "text";
  const done = await (await getDb()).as(bot(tenantId), async (tx) => {
    const [t] = await tx.query<{ ai: boolean; locale: Locale }>("select modules->>'chatbot' = 'true' as ai, default_locale as locale from tenants where id = $1", [tenantId]);
    if (m.providerId && (await tx.query("select 1 from messages where tenant_id = $1 and provider_id = $2", [tenantId, m.providerId])).length) return null;
    const locale = m.text ? detectLocale(m.text, t!.locale) : undefined;
    const lead = wa ? await saveLead(tx, tenantId, { phone: m.externalId, ...(m.name ? { name: m.name } : {}), source: "whatsapp", consent: true, link: codeInText(m.text), ...(locale ? { locale } : {}) }) : null;
    const [c] = await tx.query<{ id: string; mode: "ai" | "human"; leadId: string | null }>(
      `insert into conversations (tenant_id, lead_id, channel, external_id) values ($1,$2,$3,$4)
       on conflict (tenant_id, channel, external_id) do update set lead_id = coalesce(excluded.lead_id, conversations.lead_id) returning id, mode, lead_id as "leadId"`, [tenantId, lead?.id ?? null, m.channel, m.externalId]);
    const added = await tx.query(
      "insert into messages (tenant_id, conversation_id, author, kind, body, media_id, provider_id, status) values ($1,$2,'customer',$3,$4,$5,$6,'received') on conflict do nothing returning id",
      [tenantId, c!.id, kind, m.text, m.mediaId ?? null, m.providerId ?? null]);
    if (!added.length) return null;
    const stop = wa && isStop(m.text), ai = t!.ai && c!.mode === "ai" && !stop && !m.autoReply && (kind === "text" || kind === "audio");
    await tx.query(
      `update conversations set unread = unread + 1, last_customer_at = clock_timestamp(), last_message_at = clock_timestamp(), reply_due_at = case when $3::boolean then clock_timestamp() end,
         needs_human = needs_human or $4::boolean where tenant_id = $1 and id = $2`, [tenantId, c!.id, ai, !ai && !stop && !m.autoReply && c!.mode === "ai"]);
    let send: string | null = null;
    if (c!.leadId) await stopSequences(tx, tenantId, c!.leadId, "The customer wrote back");
    if (c!.leadId && stop) {
      await tx.query("update leads_crm set opted_out = true where tenant_id = $1 and id = $2", [tenantId, c!.leadId]);
      await stopFollowups(tx, tenantId, c!.leadId, "The customer opted out");
      send = await addMessage(tx, tenantId, c!.id, "system", customerText(locale ?? t!.locale, "stopped"));
    } else if (m.autoReply) send = await addMessage(tx, tenantId, c!.id, "system", m.autoReply);
    else if (c!.leadId) await planFollowups(tx, tenantId, c!.leadId);
    return { id: c!.id, leadId: c!.leadId, ai, alert: !ai && !stop && !m.autoReply, isNew: lead?.isNew ?? false, send };
  });
  if (!done) return null;
  await inBackground(async () => {
    if (done.send) await deliver(tenantId, done.send);
    if (done.isNew) await alertBusiness(tenantId, "alertLead", m.name || m.externalId, `/app/inbox/${done.id}`);
    if (done.alert) await alertBusiness(tenantId, "alertChat", m.text, `/app/inbox/${done.id}`);
    if (kind === "image" && m.mediaId && m.providerId) await takePicture(tenantId, { conversationId: done.id, leadId: done.leadId, mediaId: m.mediaId, providerId: m.providerId });
    if (!done.ai) return;
    // Bookings, points and "where is my order" are looked up, not left to the AI.
    const known = kind === "text" ? await quickReply(tenantId, m, done.leadId) : null;
    if (known) await replyNow(tenantId, done.id, known); else await answer(tenantId, done.id);
  });
  return done.id;
}
/** Sends a looked-up answer, unless a person has taken the chat over in the meantime. */
export async function replyNow(tenantId: string, conversationId: string, text: string): Promise<void> {
  const id = await (await getDb()).as(bot(tenantId), async (tx) => {
    const [c] = await tx.query("update conversations set reply_due_at = null where tenant_id = $1 and id = $2 and mode = 'ai' returning id", [tenantId, conversationId]);
    return c ? addMessage(tx, tenantId, conversationId, "system", text) : null;
  });
  if (id) await deliver(tenantId, id);
}

export async function addMessage(tx: Tx, tenantId: string, conversationId: string, author: "ai" | "staff" | "system", body: string, template?: TemplateRef): Promise<string> {
  const [m] = await tx.query<{ id: string }>("insert into messages (tenant_id, conversation_id, author, kind, body, template, status) values ($1,$2,$3,$4,$5,$6,'queued') returning id",
    [tenantId, conversationId, author, template ? "template" : "text", body, template ? JSON.stringify(template) : null]);
  await tx.query("update conversations set last_message_at = clock_timestamp() where tenant_id = $1 and id = $2", [tenantId, conversationId]);
  return m!.id;
}
/** Queues an approved WhatsApp template for a person, in their WhatsApp chat. `to` is another number that asked for their news, such as a parent's. */
export async function addTemplate(tx: Tx, tenantId: string, leadId: string, name: TemplateName, params: string[], to?: string): Promise<string> {
  const [l] = await tx.query<{ phone: string; locale: Locale }>("select l.phone, coalesce(l.locale, t.default_locale) as locale from leads_crm l join tenants t on t.id = l.tenant_id where l.tenant_id = $1 and l.id = $2", [tenantId, leadId]);
  const [c] = await tx.query<{ id: string }>("insert into conversations (tenant_id, lead_id, channel, external_id) values ($1,$2,'whatsapp',$3) on conflict (tenant_id, channel, external_id) do update set lead_id = case when $4::boolean then coalesce(conversations.lead_id, excluded.lead_id) else excluded.lead_id end returning id", [tenantId, leadId, to ?? l!.phone, !!to]);
  const language = templateLocale(l!.locale);
  return addMessage(tx, tenantId, c!.id, "system", renderTemplate(name, language, params), { name, language, params });
}

/** Sends one queued message. Claiming it first means two workers can never send it twice. */
export async function deliver(tenantId: string, messageId: string): Promise<void> {
  const db = await getDb(), who = bot(tenantId);
  const m = await db.as(who, async (tx) => (await tx.query<{ body: string; template: TemplateRef | null; channel: string; to: string; from: string | null; open: boolean }>(
    `update messages m set status = case when c.channel = 'web' then 'sent' else 'sending' end from conversations c join tenants t on t.id = c.tenant_id
     where m.tenant_id = $1 and m.id = $2 and m.status = 'queued' and c.id = m.conversation_id
     returning m.body, m.template, c.channel, c.external_id as "to", t.whatsapp_phone_number_id as "from", coalesce(c.last_customer_at > now() - interval '24 hours', false) as open`, [tenantId, messageId]))[0]);
  if (!m || m.channel === "web") return;
  if (m.channel === "instagram") {
    const r = m.open ? await sendInstagram(tenantId, m.to, m.body) : { status: "failed" as const, error: "More than 24 hours since the customer wrote" };
    await db.as(who, (tx) => tx.query("update messages set status = $3, provider_id = $4, error = $5 where tenant_id = $1 and id = $2", [tenantId, messageId, r.status, r.status === "sent" ? r.providerId : null, r.status === "failed" ? r.error : null]));
    return;
  }
  const r = !m.template && !m.open ? { status: "failed" as const, error: "More than 24 hours since the customer wrote", account: false } : await sendWhatsApp(m.from, m.to, m.template ? { template: m.template } : { text: m.body });
  await db.as(who, (tx) => tx.query("update messages set status = $3, provider_id = $4, error = $5 where tenant_id = $1 and id = $2", [tenantId, messageId, r.status, r.status === "sent" ? r.providerId : null, r.status === "failed" ? r.error : null]));
  if (r.status === "sent") await recordWhatsApp(tenantId, m.template ? WA_TEMPLATES[m.template.name as TemplateName].category : "service");
  if (r.status === "sent" || (r.status === "failed" && r.account)) await db.system((tx) => tx.query("update tenants set whatsapp_status = $2 where id = $1 and whatsapp_status <> $2", [tenantId, r.status === "sent" ? "connected" : m.from ? "error" : "not_connected"]));
}

/** Writes the AI's reply to a waiting chat. Drops it if a person took over, or the customer wrote more, while the AI was thinking. */
export async function answer(tenantId: string, conversationId: string): Promise<void> {
  const db = await getDb(), who = bot(tenantId);
  // The minute's claim stops two workers answering at once, and lets another try if this one dies.
  const c = await db.as(who, async (tx) => (await tx.query<{ seen: string; business: string; locale: Locale; vertical: Vertical; modules: Partial<ModuleFlags>; changes: FeatureChanges }>(
    `update conversations c set reply_due_at = clock_timestamp() + interval '60 seconds' from tenants t where c.tenant_id = $1 and c.id = $2 and c.mode = 'ai' and c.reply_due_at <= clock_timestamp() and t.id = c.tenant_id
     returning c.last_customer_at::text as seen, t.name as business, t.vertical, t.modules, t.features as changes, coalesce((select locale from leads_crm l where l.id = c.lead_id), t.default_locale) as locale`, [tenantId, conversationId]))[0]);
  if (!c) return;
  const careful = withSwitches(c).features.includes("careful_chat");
  const llm = getLlm();
  let out: { reply: string; handoff: boolean; summary: string; locale: Locale } = { reply: customerText(c.locale, "handoff"), handoff: true, summary: "The AI could not answer.\nRead the chat and reply.", locale: c.locale };
  let tokensIn = 0, tokensOut = 0;
  try {
    if (!llm) throw new Error("No AI account is connected");
    for (const v of await db.as(who, (tx) => tx.query<{ id: string; mediaId: string }>(`select id, media_id as "mediaId" from messages where tenant_id = $1 and conversation_id = $2 and kind = 'audio' and body = '' and media_id is not null order by created_at desc limit 3`, [tenantId, conversationId]))) {
      const audio = await fetchMedia(v.mediaId), t = await llm.transcribe(audio.bytes, audio.mimeType);
      tokensIn += t.tokensIn; tokensOut += t.tokensOut;
      await db.as(who, (tx) => tx.query("update messages set body = $3 where tenant_id = $1 and id = $2", [tenantId, v.id, t.value.slice(0, 4000)]));
    }
    const turns = (await db.as(who, (tx) => tx.query<{ author: string; body: string }>("select author, body from messages where tenant_id = $1 and conversation_id = $2 and body <> '' order by created_at desc limit 12", [tenantId, conversationId])))
      .reverse().map((m): Turn => ({ from: m.author === "customer" ? "customer" : "business", text: m.body }));
    while (turns[0]?.from === "business") turns.shift();
    const question = turns.filter((t) => t.from === "customer").slice(-2).map((t) => t.text).join("\n");
    if (!question) throw new Error("There is nothing to read");
    // Which product to buy, and what it will earn, is never answered by a machine (FIN-05). Everything written since our last reply counts.
    const since = turns.slice(turns.findLastIndex((x) => x.from === "business") + 1).map((x) => x.text), advice = careful && since.find(asksForAdvice);
    if (advice) { const locale = detectLocale(advice, c.locale); out = { reply: customerText(locale, "adviceForPerson"), handoff: true, summary: `Asks for advice: "${advice.slice(0, 160)}".\nReply or call. The assistant gave no opinion.`, locale }; }
    else {
      const a = await llm.answer({ business: c.business, facts: await findFacts(tenantId, question, llm), turns, fallback: c.locale });
      tokensIn += a.tokensIn; tokensOut += a.tokensOut; out = a.value;
    }
  } catch (e) { console.error("AI reply failed", (e as Error).message); }
  if (tokensIn) await recordUsage(tenantId, "llm_tokens", tokensIn + tokensOut, COST.llm(tokensIn, tokensOut));

  const sent = await db.as(who, async (tx) => {
    const [now] = await tx.query<{ mode: string; seen: string; leadId: string | null; waiting: boolean }>(`select mode, last_customer_at::text as seen, lead_id as "leadId", needs_human as waiting from conversations where tenant_id = $1 and id = $2 for update`, [tenantId, conversationId]);
    if (!now || now.mode !== "ai" || now.seen !== c.seen) return null;
    await tx.query("update conversations set reply_due_at = null, needs_human = needs_human or $3::boolean, summary = $4 where tenant_id = $1 and id = $2", [tenantId, conversationId, out.handoff, out.summary]);
    if (now.leadId) await tx.query("update leads_crm set locale = $3 where tenant_id = $1 and id = $2", [tenantId, now.leadId, out.locale]);
    return { id: await addMessage(tx, tenantId, conversationId, "ai", out.reply), alert: out.handoff && !now.waiting };
  });
  if (!sent) return;
  await deliver(tenantId, sent.id);
  if (sent.alert) await alertBusiness(tenantId, "alertChat", out.summary, `/app/inbox/${conversationId}`);
}
