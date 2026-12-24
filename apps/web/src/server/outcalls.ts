import { mayCallNow, nextCallTime, type CallRequest, type Principal } from "@accelsmb/core";
import { as, iso, log, tenantOf } from "./common";
import { getDb } from "./db";
import { HttpError, notFound } from "./errors";
import { isLocal } from "./llm";
import { bot } from "./usage";

/** Why this person may not be called, or null. Checked when a call is planned and again just before it is made. */
const REFUSED = `case when not (t.modules->>'voice' = 'true') then 'Calls are switched off for this client' when l.phone is null then 'There is no number' when l.dnd then 'The number is marked do not disturb' when l.opted_out then 'The customer opted out' when l.call_consent_at is null then 'The customer has not agreed to calls' end`;
export async function planCall(tenantId: string, leadId: string, purpose: string, due: Date = new Date(), who?: Principal): Promise<{ id: string } | { refused: string }> {
  return as(who ?? bot(tenantId), async (tx) => {
    const [l] = await tx.query<{ why: string | null }>(`select ${REFUSED} as why from leads_crm l join tenants t on t.id = l.tenant_id where l.tenant_id = $1 and l.id = $2`, [tenantId, leadId]);
    if (!l) throw notFound();
    if (l.why) return { refused: l.why };
    if ((await tx.query("select 1 from call_requests where tenant_id = $1 and lead_id = $2 and (status in ('scheduled','calling') or (status in ('done','test') and created_at > now() - interval '1 day'))", [tenantId, leadId])).length) return { refused: "This person was already called, or will be, within a day" };
    const [c] = await tx.query<{ id: string }>("insert into call_requests (tenant_id, lead_id, purpose, due_at) values ($1,$2,$3,$4) returning id", [tenantId, leadId, purpose, nextCallTime(due).toISOString()]);
    if (who) await log(tx, who, tenantId, "call.planned", { leadId, purpose });
    return { id: c!.id };
  });
}
export async function requestCall(who: Principal, id: string, v: { leadId: string; purpose: string; dueAt: string | null }) {
  const r = await planCall(id, v.leadId, v.purpose, v.dueAt ? new Date(v.dueAt) : new Date(), who);
  if ("refused" in r) throw new HttpError(409, "call_not_allowed", r.refused);
  return r;
}
export const listCalls = (who: Principal, id: string): Promise<CallRequest[]> => as(who, async (tx) => (await tx.query<CallRequest>(`select c.id, c.purpose, c.due_at as "dueAt", c.status, c.reason, c.lead_id as "leadId", l.name, l.phone from call_requests c join leads_crm l on l.id = c.lead_id where c.tenant_id = $1 order by c.created_at desc limit 100`, [id])).map((c) => ({ ...c, dueAt: iso(c.dueAt)! })));
export async function makeCall(tenantId: string, callId: string, now = new Date()): Promise<boolean> {
  const c = await as(bot(tenantId), async (tx) => {
    const [c] = await tx.query<{ purpose: string; phone: string; name: string; agent: string | null; from: string | null; why: string | null }>(`select c.purpose, l.phone, l.name, t.voice_agent_id as agent, t.voice_number as "from", ${REFUSED} as why from call_requests c join leads_crm l on l.id = c.lead_id join tenants t on t.id = c.tenant_id where c.tenant_id = $1 and c.id = $2 and c.status = 'scheduled' for update of c skip locked`, [tenantId, callId]);
    if (!c) return null;
    if (c.why) { await tx.query("update call_requests set status = 'blocked', reason = $3 where tenant_id = $1 and id = $2", [tenantId, callId, c.why]); return null; }
    if (!mayCallNow(now)) { await tx.query("update call_requests set due_at = $3 where tenant_id = $1 and id = $2", [tenantId, callId, nextCallTime(now).toISOString()]); return null; }
    await tx.query("update call_requests set status = 'calling' where tenant_id = $1 and id = $2", [tenantId, callId]);
    return { ...c, business: (await tenantOf(tx, tenantId)).name };
  });
  if (!c) return false;
  let out: { status: string; reason?: string; ref?: string };
  if (!process.env.BOLNA_API_KEY || !c.agent) out = isLocal() ? { status: "test" } : { status: "failed", reason: "Bolna is not connected" };
  else try {
    const res = await fetch("https://api.bolna.ai/call", { method: "POST", headers: { authorization: `Bearer ${process.env.BOLNA_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ agent_id: c.agent, recipient_phone_number: c.phone, ...(c.from ? { from_phone_number: c.from } : {}), user_data: { name: c.name, business: c.business, purpose: c.purpose } }), signal: AbortSignal.timeout(10_000) });
    const r = (await res.json().catch(() => null)) as { execution_id?: string } | null;
    out = res.ok && r?.execution_id ? { status: "done", ref: r.execution_id } : { status: "failed", reason: `Bolna refused it (${res.status})` };
  } catch { out = { status: "failed", reason: "Bolna did not answer" }; } // never tried again by itself: the phone may have rung
  await as(bot(tenantId), (tx) => tx.query("update call_requests set status = $3, reason = $4, provider_id = $5 where tenant_id = $1 and id = $2", [tenantId, callId, out.status, out.reason ?? null, out.ref ?? null]));
  return out.status === "done" || out.status === "test";
}
export const dueCalls = async (now: Date) => (await getDb()).system((tx) => tx.query<{ id: string; tenantId: string }>(`select x.id, x.tenant_id as "tenantId" from call_requests x join tenants t on t.id = x.tenant_id and t.status <> 'suspended' where x.status = 'scheduled' and x.due_at <= $1 order by x.due_at limit 50`, [now.toISOString()]));
