import { createHmac } from "node:crypto";
import { emailLeadSchema, incomingLeadSchema, normalisePhone, readPortalEmail } from "@accelsmb/core";
import type { Principal, connectionSchema } from "@accelsmb/core";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { addTemplate, deliver, inBackground, planFollowups, receive, saveLead } from "./chat";
import { as, log, openTenant, tenantOf } from "./common";
import { getDb } from "./db";
import { HttpError, forbidden } from "./errors";
import { isLocal } from "./llm";
import { seal, unseal } from "./secrets";
import { bot } from "./usage";
import { same } from "./whatsapp";

interface Enquiry { source: string; phone: string; name: string; message: string; email?: string; consent: boolean; link?: string | null; eventId: string }
/** Stores an enquiry from anywhere and answers it on WhatsApp straight away (ACQ-01). A repeated event does nothing. */
export async function takeLead(tenantId: string, e: Enquiry): Promise<{ id: string } | null> {
  const db = await getDb();
  const out = await db.as(bot(tenantId), async (tx) => {
    const t = await tenantOf(tx, tenantId);
    await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`lead:${tenantId}:${e.phone}`]);
    const lead = await saveLead(tx, tenantId, { phone: e.phone, name: e.name, source: e.source, consent: e.consent, link: e.link ?? null });
    if (e.email) await tx.query("update leads_crm set email = coalesce(email, $3) where tenant_id = $1 and id = $2", [tenantId, lead.id, e.email]);
    if (e.message) await tx.query("update leads_crm set notes = left(concat_ws(E'\\n', nullif(notes, ''), $3::text), 4000) where tenant_id = $1 and id = $2", [tenantId, lead.id, `${e.source}: ${e.message}`]);
    await planFollowups(tx, tenantId, lead.id);
    // One instant reply a day, only to people who agreed to be written to, and never after they opted out.
    const [ok] = await tx.query("select 1 from leads_crm l where l.tenant_id = $1 and l.id = $2 and l.whatsapp_consent_at is not null and not l.opted_out and not exists (select 1 from messages m join conversations c on c.id = m.conversation_id where c.lead_id = l.id and m.template->>'name' = 'accelsmb_lead_reply' and m.created_at > now() - interval '1 day')", [tenantId, lead.id]);
    const about = (e.message || t.name).replace(/\s+/g, " ").slice(0, 80);
    return { ...lead, send: ok ? await addTemplate(tx, tenantId, lead.id, "accelsmb_lead_reply", [t.name, about]) : null, call: t.growth.leadCallback && t.modules.voice };
  });
  if (out.send) await deliver(tenantId, out.send);
  await inBackground(async () => {
    await alertBusiness(tenantId, "alertLead", e.name || e.phone, `/app/customers/${out.id}`);
    if (out.call) { const { planCall } = await import("./outcalls"); await planCall(tenantId, out.id, `Call back about their enquiry: ${e.message.slice(0, 200) || "general"}`); }
  });
  return { id: out.id };
}
/** The enquiry form on a client's own website. */
export async function formLead(id: string, v: z.output<typeof incomingLeadSchema>, link: string | null): Promise<void> {
  await as(bot(id), async (tx) => {
    await openTenant(tx, id);
    const [n] = await tx.query<{ all: number }>("select count(*)::int as all from leads_crm where tenant_id = $1 and source = 'website' and created_at > now() - interval '10 minutes'", [id]);
    if (n!.all >= 60) throw new HttpError(429, "rate_limited", "Please try again in a few minutes");
  });
  await takeLead(id, { source: "website", phone: v.phone, name: v.name, message: v.message, email: v.email, consent: v.consent, link: v.link && (!link || link.startsWith("~")) ? `${v.link}${link ?? ""}` : link, eventId: "" });
}
/** Claims an event id. False when it was handled before. */
const first = async (provider: string, eventId: string, tenantId: string) => (await (await getDb()).system((tx) => tx.query("insert into processed_webhooks (provider, event_id, tenant_id) values ($1,$2,$3) on conflict do nothing returning event_id", [provider, eventId.slice(0, 200), tenantId]))).length > 0;
const unclaim = async (provider: string, eventId: string) => { await (await getDb()).system((tx) => tx.query("delete from processed_webhooks where provider = $1 and event_id = $2", [provider, eventId.slice(0, 200)])); };

/** Emails from Justdial and IndiaMART, passed on by the agency's mail forwarder. */
export async function portalEmail(req: Request): Promise<{ saved: boolean }> {
  const want = process.env.LEADS_WEBHOOK_SECRET, got = req.headers.get("x-accelsmb-secret");
  if (!want || !got || !same(want, got)) throw forbidden();
  const v = emailLeadSchema.safeParse(await req.json().catch(() => null));
  if (!v.success) throw new HttpError(400, "invalid", v.error.issues[0]!.message);
  const lead = readPortalEmail(v.data.from, v.data.text);
  if (!lead) return { saved: false };
  if (!(await first("portal", v.data.messageId, v.data.tenant))) return { saved: false };
  // They asked the portal to pass their number to this business, but not for WhatsApp offers: the team rings them.
  try { await takeLead(v.data.tenant, { source: lead.portal.toLowerCase(), phone: lead.phone, name: lead.name, message: lead.message || v.data.subject, consent: false, eventId: v.data.messageId }); } catch (e) { await unclaim("portal", v.data.messageId); throw e; }
  return { saved: true };
}

type MetaBody = { object?: string; entry?: { id?: string; changes?: { field?: string; value?: { leadgen_id?: string; page_id?: string; form_id?: string } }[]; messaging?: { sender?: { id?: string }; message?: { mid?: string; text?: string; is_echo?: boolean } }[] }[] };
const connected = async (provider: string, externalId: string) => (await (await getDb()).system((tx) => tx.query<{ id: string; token: string | null }>("select c.tenant_id as id, s.meta_token as token from connections c join tenants t on t.id = c.tenant_id and t.status <> 'suspended' left join tenant_secrets s on s.tenant_id = c.tenant_id where c.provider = $1 and c.external_id = $2", [provider, externalId])))[0];
const graph = (path: string) => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v27.0"}/${path}`;
/** Facebook and Instagram lead forms, and Instagram messages. */
export async function metaEvents(req: Request): Promise<void> {
  const raw = await req.text(), secret = process.env.META_APP_SECRET, given = req.headers.get("x-hub-signature-256") ?? "";
  if (!secret || !same(given, `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`)) throw forbidden();
  const body = JSON.parse(raw) as MetaBody;
  let failed = false;
  for (const e of body.entry ?? []) {
    if (body.object === "page") for (const c of e.changes ?? []) {
      const v = c.value;
      if (c.field !== "leadgen" || !v?.leadgen_id || !/^\d+$/.test(v.leadgen_id)) continue;
      const t = await connected("meta_page", v.page_id ?? e.id ?? "");
      if (!t?.token || !(await first("meta_lead", v.leadgen_id, t.id))) continue;
      try {
        const res = await fetch(graph(v.leadgen_id), { headers: { authorization: `Bearer ${unseal(t.token, t.id)}` }, signal: AbortSignal.timeout(8_000) });
        if (!res.ok) throw new Error(`Meta answered ${res.status}`);
        const fields = ((await res.json()) as { field_data?: { name?: string; values?: string[] }[] }).field_data ?? [], get = (re: RegExp) => fields.find((f) => re.test(f.name ?? ""))?.values?.[0] ?? "";
        const phone = normalisePhone(get(/phone|mobile/i));
        if (!phone) continue;
        const agreed = /^(yes|true|i agree|agree)/i.test(get(/whatsapp|consent/i));
        await takeLead(t.id, { source: "meta_ads", phone, name: get(/full_name|^name$/i).slice(0, 120), email: get(/email/i), message: fields.filter((f) => !/phone|mobile|name|email|whatsapp|consent/i.test(f.name ?? "")).map((f) => `${f.name}: ${f.values?.join(", ")}`).join("; ").slice(0, 1500), consent: agreed, eventId: v.leadgen_id });
      } catch (err) { console.error("Meta lead failed", (err as Error).message); await unclaim("meta_lead", v.leadgen_id); failed = true; }
    }
    if (body.object === "instagram") for (const m of e.messaging ?? []) {
      if (!m.sender?.id || !m.message?.mid || m.message.is_echo) continue;
      const t = await connected("instagram", e.id ?? "");
      if (t) try { await receive(t.id, { channel: "instagram", externalId: m.sender.id, text: (m.message.text ?? "").slice(0, 4000), kind: m.message.text ? "text" : "other", providerId: m.message.mid.slice(0, 200) }); } catch (err) { console.error("Instagram message failed", err); failed = true; }
    }
  }
  if (failed) throw new HttpError(500, "error", "Some events were not stored"); // Meta sends them again
}
export async function sendInstagram(tenantId: string, to: string, text: string): Promise<{ status: "sent"; providerId: string } | { status: "test" } | { status: "failed"; error: string }> {
  const [c] = await (await getDb()).system((tx) => tx.query<{ ig: string; token: string | null }>("select c.external_id as ig, s.meta_token as token from connections c left join tenant_secrets s on s.tenant_id = c.tenant_id where c.tenant_id = $1 and c.provider = 'instagram'", [tenantId]));
  if (!c?.token) return isLocal() ? { status: "test" } : { status: "failed", error: "Instagram is not connected" };
  // Instagram allows 1,000 bytes; Hindi and Bengali letters take three each.
  let body = text; while (Buffer.byteLength(body) > 1000) body = [...body].slice(0, -10).join("");
  try {
    const res = await fetch(`https://graph.instagram.com/${process.env.META_GRAPH_VERSION || "v27.0"}/${c.ig}/messages`, { method: "POST", headers: { authorization: `Bearer ${unseal(c.token, tenantId)}`, "content-type": "application/json" }, body: JSON.stringify({ recipient: { id: to }, message: { text: body } }), signal: AbortSignal.timeout(10_000) });
    const r = (await res.json().catch(() => null)) as { message_id?: string } | null;
    return res.ok && r?.message_id ? { status: "sent", providerId: r.message_id } : { status: "failed", error: `Instagram refused it (${res.status})` };
  } catch { return { status: "failed", error: "Instagram did not answer" }; }
}

/** Accounts at other companies. Keys are encrypted on arrival and never shown again. */
export async function saveConnection(who: Principal, id: string, v: z.output<typeof connectionSchema>) {
  if (who.role !== "agency_admin") throw forbidden();
  const column = { meta_page: "meta_token", instagram: "meta_token", borzo: "borzo_token", petpooja: null, posist: null }[v.provider];
  await (await getDb()).system(async (tx) => {
    if (column && v.secret) await tx.query(`insert into tenant_secrets (tenant_id, ${column}) values ($1,$2) on conflict (tenant_id) do update set ${column} = excluded.${column}, updated_at = now()`, [id, seal(v.secret, id)]);
    if (v.provider === "borzo" && v.callbackSecret) await tx.query("insert into tenant_secrets (tenant_id, borzo_callback_secret) values ($1,$2) on conflict (tenant_id) do update set borzo_callback_secret = excluded.borzo_callback_secret, updated_at = now()", [id, seal(v.callbackSecret, id)]);
    await tx.query("insert into connections (tenant_id, provider, external_id) values ($1,$2,nullif($3,'')) on conflict (tenant_id, provider) do update set external_id = excluded.external_id, status = 'connected', error = null", [id, v.provider, v.externalId]);
    await log(tx, who, id, "connection.saved", { provider: v.provider });
  });
}
export const listConnections = (who: Principal, id: string) => as(who, (tx) => tx.query<{ provider: string; externalId: string | null; status: string; error: string | null; lastSyncAt: string | null }>(`select provider, external_id as "externalId", status, error, last_sync_at as "lastSyncAt" from connections where tenant_id = $1 order by provider`, [id]));
