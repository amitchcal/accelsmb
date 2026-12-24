import { normalisePhone } from "@accelsmb/core";
import { alertBusiness } from "./alerts";
import { addTemplate, deliver, inBackground, saveLead } from "./chat";
import { getDb } from "./db";
import { getLlm } from "./llm";
import { COST, bot, recordUsage } from "./usage";

interface CallIn { provider: string; id: string; direction: "inbound" | "outbound"; phone: string | null; outcome: "answered" | "missed"; summary: string; transcript: string; seconds: number; costCents: number }

/** Records a finished call once, however often it is reported. A missed caller gets a WhatsApp message at once; an answered one gets a way to continue there. */
export async function recordCall(tenantId: string, c: CallIn): Promise<void> {
  const db = await getDb(), who = bot(tenantId);
  const done = await db.as(who, async (tx) => {
    const lead = c.phone ? await saveLead(tx, tenantId, { phone: c.phone, source: "call" }) : null;
    const [t] = await tx.query<{ name: string; voice: boolean }>("select name, modules->>'voice' = 'true' as voice from tenants where id = $1", [tenantId]);
    // Someone who calls three times in a row gets one message, not three.
    const message = !!lead && t!.voice && c.direction === "inbound" && !(await tx.query(
      "select 1 from messages m join conversations v on v.id = m.conversation_id where v.tenant_id = $1 and v.lead_id = $2 and m.template->>'name' in ('accelsmb_missed_call','accelsmb_call_summary') and m.created_at > now() - interval '1 hour'", [tenantId, lead.id])).length;
    const [row] = await tx.query<{ id: string }>(
      `insert into calls (tenant_id, lead_id, provider, provider_call_id, direction, phone, outcome, summary, transcript, duration_seconds, recovered) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict (provider, provider_call_id) do nothing returning id`,
      [tenantId, lead?.id ?? null, c.provider, c.id, c.direction, c.phone, c.outcome, c.summary, c.transcript, c.seconds, message && c.outcome === "missed"]);
    if (!row) return null;
    return { id: row.id, isNew: lead?.isNew ?? false, leadId: lead?.id, send: message ? await addTemplate(tx, tenantId, lead.id, c.outcome === "missed" ? "accelsmb_missed_call" : "accelsmb_call_summary", [t!.name]) : null };
  });
  if (!done) return;
  if (done.send) await deliver(tenantId, done.send); // straight away: the aim is under 5 seconds
  await inBackground(async () => {
    if (done.isNew && done.leadId) await alertBusiness(tenantId, "alertLead", c.phone!, `/app/customers/${done.leadId}`);
    if (c.costCents > 0) await recordUsage(tenantId, "voice_seconds", c.seconds, COST.cents(c.costCents));
    const llm = getLlm();
    if (!c.summary && c.transcript && llm) {
      const s = await llm.summarise(c.transcript);
      await db.as(who, (tx) => tx.query("update calls set summary = $3 where tenant_id = $1 and id = $2", [tenantId, done.id, s.value.slice(0, 1000)]));
      if (s.tokensIn) await recordUsage(tenantId, "llm_tokens", s.tokensIn + s.tokensOut, COST.llm(s.tokensIn, s.tokensOut));
    }
  });
}

const FINAL = ["completed", "no-answer", "busy", "failed", "canceled", "stopped", "error", "balance-low"];
type Bolna = { id?: unknown; agent_id?: unknown; status?: unknown; conversation_duration?: unknown; transcript?: unknown; summary?: unknown; total_cost?: unknown; telephony_data?: { call_type?: unknown; from_number?: unknown; to_number?: unknown } | null };
/** Bolna reports every change of state; only the last one is a finished call. */
export async function bolnaEvent(p: Bolna): Promise<void> {
  if (typeof p.id !== "string" || typeof p.agent_id !== "string" || !FINAL.includes(String(p.status))) return;
  const [t] = await (await getDb()).system((tx) => tx.query<{ id: string }>("select id from tenants where voice_agent_id = $1 and status <> 'suspended'", [p.agent_id]));
  if (!t) return;
  const inbound = p.telephony_data?.call_type !== "outbound", seconds = Math.max(0, Math.round(Number(p.conversation_duration) || 0));
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  await recordCall(t.id, {
    provider: "bolna", id: p.id.slice(0, 120), direction: inbound ? "inbound" : "outbound", phone: normalisePhone(text(inbound ? p.telephony_data?.from_number : p.telephony_data?.to_number, 20)),
    outcome: p.status === "completed" && seconds > 0 ? "answered" : "missed", summary: text(p.summary, 1000), transcript: text(p.transcript, 50_000), seconds, costCents: Math.max(0, Number(p.total_cost) || 0),
  });
}
/** A dropped call reported by any phone system, matched by the number that was called. */
export async function missedCall(v: { callId: string; from: string; to: string }): Promise<void> {
  const [t] = await (await getDb()).system((tx) => tx.query<{ id: string }>("select id from tenants where voice_number = $1 and status <> 'suspended'", [v.to]));
  if (t) await recordCall(t.id, { provider: "phone", id: v.callId, direction: "inbound", phone: v.from, outcome: "missed", summary: "", transcript: "", seconds: 0, costCents: 0 });
}
