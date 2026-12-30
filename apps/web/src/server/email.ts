import type { Principal, Sequence, SequenceStep, enrolSchema, sequenceSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { createHmac } from "node:crypto";
import type { z } from "zod";
import { addTemplate, deliver } from "./chat";
import { as, log, newToken, tenantOf } from "./common";
import { getDb } from "./db";
import { forbidden, notFound } from "./errors";
import { isLocal } from "./llm";
import { appUrl } from "./site-url";
import { bot, recordUsage } from "./usage";
import { same } from "./whatsapp";

export const listSequences = (who: Principal, id: string): Promise<Sequence[]> => as(who, (tx) => tx.query<Sequence>(
  `select s.id, s.name, s.steps, s.is_active as "isActive", (select count(*)::int from sequence_enrolments e where e.sequence_id = s.id and e.status = 'active') as active, (select count(*)::int from sequence_enrolments e where e.sequence_id = s.id and e.status = 'done') as finished, (select count(*)::int from sequence_enrolments e where e.sequence_id = s.id and e.status = 'stopped') as stopped from sequences s where s.tenant_id = $1 order by s.created_at desc`, [id]));
export const createSequence = (who: Principal, id: string, v: z.output<typeof sequenceSchema>) => as(who, async (tx) => {
  const [s] = await tx.query<{ id: string }>("insert into sequences (tenant_id, name, steps, is_active) values ($1,$2,$3,$4) returning id", [id, v.name, JSON.stringify(v.steps), v.isActive]);
  await log(tx, who, id, "series.created", { name: v.name });
  return { id: s!.id };
});
export const setSequence = (who: Principal, id: string, sequenceId: string, on: boolean) => as(who, async (tx) => { if (!(await tx.query("update sequences set is_active = $3 where tenant_id = $1 and id = $2 returning id", [id, sequenceId, on])).length) throw notFound(); });
/** Adds people who gave permission. How they gave it is written on their record, because the law and the email company both ask. */
export const enrol = (who: Principal, id: string, sequenceId: string, v: z.output<typeof enrolSchema>) => as(who, async (tx) => {
  const [s] = await tx.query<{ steps: SequenceStep[] }>("select steps from sequences where tenant_id = $1 and id = $2 and is_active", [id, sequenceId]);
  if (!s) throw notFound();
  let added = 0;
  const mail = s.steps.some((x) => x.channel === "email"), whatsapp = s.steps.some((x) => x.channel === "whatsapp");
  for (const leadId of v.leadIds) {
    // For WhatsApp the person must have agreed themselves; staff cannot tick that for them here.
    const [ok] = await tx.query("update leads_crm set email_consent_at = case when $3::boolean then coalesce(email_consent_at, now()) else email_consent_at end, email_basis = case when $3::boolean then coalesce(email_basis, $4) else email_basis end where tenant_id = $1 and id = $2 and (not $3::boolean or (email is not null and not email_opted_out)) and (not $5::boolean or (phone is not null and whatsapp_consent_at is not null and not opted_out)) returning id", [id, leadId, mail, v.basis, whatsapp]);
    if (ok) added += (await tx.query("insert into sequence_enrolments (tenant_id, sequence_id, lead_id, next_at) values ($1,$2,$3, now() + make_interval(days => $4)) on conflict do nothing returning id", [id, sequenceId, leadId, s.steps[0]!.afterDays])).length;
  }
  await log(tx, who, id, "series.people_added", { sequenceId, added, basis: v.basis });
  return { added, skipped: v.leadIds.length - added };
});
/** Any answer from the person, or opting out, ends the series. */
export const stopSequences = (tx: Tx, tenantId: string, leadId: string, reason: string) => tx.query("update sequence_enrolments set status = 'stopped', reason = $3 where tenant_id = $1 and lead_id = $2 and status = 'active'", [tenantId, leadId, reason]);

const fill = (s: string, name: string, business: string) => s.replace(/\{\{\s*name\s*\}\}/gi, name || "there").replace(/\{\{\s*business\s*\}\}/gi, business);
export async function runStep(tenantId: string, enrolmentId: string, now: Date): Promise<boolean> {
  const out = await as(bot(tenantId), async (tx) => {
    const [e] = await tx.query<{ step: number; steps: SequenceStep[]; on: boolean; leadId: string; name: string; email: string | null; mailOk: boolean; waOk: boolean }>(
      `select e.next_step as step, s.steps, s.is_active as on, l.id as "leadId", l.name, l.email, (l.email is not null and l.email_consent_at is not null and not l.email_opted_out) as "mailOk", (l.phone is not null and l.whatsapp_consent_at is not null and not l.opted_out) as "waOk"
       from sequence_enrolments e join sequences s on s.id = e.sequence_id join leads_crm l on l.id = e.lead_id where e.tenant_id = $1 and e.id = $2 and e.status = 'active' and e.next_at <= $3 for update of e skip locked`, [tenantId, enrolmentId, now.toISOString()]);
    if (!e || !e.on) return null;
    const step = e.steps[e.step];
    if (!step || !(step.channel === "email" ? e.mailOk : e.waOk)) { await tx.query("update sequence_enrolments set status = $3, reason = $4 where tenant_id = $1 and id = $2", [tenantId, enrolmentId, step ? "stopped" : "done", step ? "No permission" : null]); return null; }
    const t = await tenantOf(tx, tenantId), next = e.steps[e.step + 1];
    await tx.query("update sequence_enrolments set next_step = next_step + 1, next_at = $3::timestamptz + make_interval(days => $4), status = case when $5::boolean then 'active' else 'done' end where tenant_id = $1 and id = $2", [tenantId, enrolmentId, now.toISOString(), next?.afterDays ?? 0, !!next]);
    if (step.channel === "whatsapp") return { message: await addTemplate(tx, tenantId, e.leadId, "accelsmb_series", [t.name, fill(step.body, e.name, t.name).replace(/\s+/g, " ").slice(0, 900)]) };
    const [m] = await tx.query<{ id: string }>("insert into emails (tenant_id, lead_id, to_address, subject, body, token) values ($1,$2,$3,$4,$5,$6) returning id", [tenantId, e.leadId, e.email, fill(step.subject, e.name, t.name), fill(step.body, e.name, t.name), newToken()]);
    return { mail: m!.id };
  });
  if (!out) return false;
  if (out.message) await deliver(tenantId, out.message); else if (out.mail) await sendEmail(tenantId, out.mail);
  return true;
}
const html = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Sends one queued email. Every one says who sent it, from where, why, and how to stop. */
export async function sendEmail(tenantId: string, emailId: string): Promise<void> {
  const m = await as(bot(tenantId), async (tx) => {
    const [m] = await tx.query<{ to: string; subject: string; body: string; token: string; basis: string | null }>(`update emails e set status = 'sending' from leads_crm l where e.tenant_id = $1 and e.id = $2 and e.status = 'queued' and l.id = e.lead_id returning e.to_address as "to", e.subject, e.body, e.token, l.email_basis as basis`, [tenantId, emailId]);
    return m && { ...m, t: await tenantOf(tx, tenantId) };
  });
  if (!m) return;
  const stop = `${appUrl()}/unsubscribe/${m.token}`, foot = [m.t.profile.legalName || m.t.name, [m.t.profile.address, m.t.profile.city].filter(Boolean).join(", "), `You get this because: ${m.basis ?? "you gave us your address"}.`].filter(Boolean);
  let result: { status: string; id?: string; error?: string };
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) result = isLocal() ? { status: "test" } : { status: "failed", error: "Email is not connected" };
  else try {
    const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "Idempotency-Key": emailId }, signal: AbortSignal.timeout(10_000), body: JSON.stringify({
      from: `${m.t.name.replace(/["<>\r\n]/g, "")} <${process.env.EMAIL_FROM}>`, to: [m.to], subject: m.subject, ...(m.t.profile.email ? { reply_to: m.t.profile.email } : {}), text: `${m.body}\n\n${foot.join("\n")}\nStop these emails: ${stop}`,
      html: `<div style="font:16px/1.6 sans-serif;max-width:600px">${m.body.split(/\n{2,}/).map((p) => `<p>${html(p).replace(/\n/g, "<br>")}</p>`).join("")}<hr><p style="font-size:13px;color:#52655f">${foot.map(html).join("<br>")}<br><a href="${stop}">Stop these emails</a></p></div>`, headers: { "List-Unsubscribe": `<${stop}>` } }) });
    const r = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    result = res.ok && r?.id ? { status: "sent", id: r.id } : { status: "failed", error: `The email company refused it (${res.status})` };
  } catch { result = { status: "failed", error: "The email company did not answer" }; }
  await as(bot(tenantId), (tx) => tx.query("update emails set status = $3, provider_id = $4, error = $5 where tenant_id = $1 and id = $2", [tenantId, emailId, result.status, result.id ?? null, result.error ?? null]));
  if (result.status === "sent") await recordUsage(tenantId, "email", 1, 0);
}
/** Opening the page changes nothing, because mail programs open links by themselves. Pressing the button does. */
export const emailOwner = async (token: string) => (await (await getDb()).system((tx) => tx.query<{ business: string; stopped: boolean }>("select t.name as business, coalesce(l.email_opted_out, true) as stopped from emails e join tenants t on t.id = e.tenant_id left join leads_crm l on l.id = e.lead_id where e.token = $1", [token])))[0] ?? null;
export async function unsubscribe(token: string): Promise<void> {
  const [e] = await (await getDb()).system((tx) => tx.query<{ tenantId: string; leadId: string | null }>(`select tenant_id as "tenantId", lead_id as "leadId" from emails where token = $1`, [token]));
  if (!e) throw notFound();
  if (e.leadId) await as(bot(e.tenantId), async (tx) => { await tx.query("update leads_crm set email_opted_out = true where tenant_id = $1 and id = $2", [e.tenantId, e.leadId]); await stopSequences(tx, e.tenantId, e.leadId!, "The person asked to stop"); });
}
/** Bounces and complaints. A complaint counts as "stop". */
export async function resendEvent(req: Request): Promise<void> {
  const raw = await req.text(), secret = process.env.RESEND_WEBHOOK_SECRET, id = req.headers.get("svix-id"), at = req.headers.get("svix-timestamp"), given = req.headers.get("svix-signature");
  if (!secret || !id || !at || !given || Math.abs(Date.now() / 1000 - Number(at)) > 300) throw forbidden();
  const want = createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64")).update(`${id}.${at}.${raw}`).digest("base64");
  if (!given.split(" ").some((s) => same(s.replace(/^v1,/, ""), want))) throw forbidden();
  const e = JSON.parse(raw) as { type?: string; data?: { email_id?: string } }, kind = { "email.bounced": "bounced", "email.complained": "complained" }[e.type ?? ""];
  if (!kind || !e.data?.email_id) return;
  const [m] = await (await getDb()).system((tx) => tx.query<{ token: string }>("update emails set status = $2 where provider_id = $1 returning token", [e.data!.email_id, kind]));
  if (m) await unsubscribe(m.token);
}
