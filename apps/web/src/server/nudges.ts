import { REMIND_DAYS, WA_TEMPLATES, addDays, atIst, formatPaise, istDay, istTime, nextDue, translate, type DueKind, type Locale, type TemplateName } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { addTemplate, deliver } from "./chat";
import { as, tenantOf } from "./common";
import { getDb } from "./db";
import { giveCoupon } from "./rewards";
import { bot } from "./usage";

interface Nudge { leadId: string; kind: string; /** The same reference is never planned twice. */ ref: string; template: TemplateName; params: string[]; due?: Date; toGuardian?: boolean }
export const planNudge = async (tx: Tx, tenantId: string, n: Nudge): Promise<string | null> => (await tx.query<{ id: string }>(
  "insert into nudges (tenant_id, lead_id, kind, ref, template, params, due_at, to_guardian) values ($1,$2,$3,$4,$5,$6,coalesce($7::timestamptz, now()),$8) on conflict (tenant_id, ref) do nothing returning id",
  [tenantId, n.leadId, n.kind, n.ref, n.template, JSON.stringify(n.params), n.due?.toISOString() ?? null, n.toGuardian ?? false]))[0]?.id ?? null;
export const cancelNudges = (tx: Tx, tenantId: string, refStart: string, reason: string) => tx.query("update nudges set status = 'cancelled', reason = $3 where tenant_id = $1 and starts_with(ref, $2) and status = 'scheduled'", [tenantId, refStart, reason]);

/** Offers and reminders to come back go out from 9 am to 9 pm only. */
const friendlyHour = (now: Date) => { const h = Number(istTime(now).slice(0, 2)); return h >= 9 && h < 21; };

/** Sends one planned message if it is still allowed and wanted. */
export async function sendNudge(tenantId: string, id: string, now = new Date()): Promise<boolean> {
  const messageId = await as(bot(tenantId), async (tx) => {
    const [n] = await tx.query<{ leadId: string; template: TemplateName; params: string[]; guardian: boolean; phone: string | null; parent: string | null; stopped: boolean; agreed: boolean; stale: boolean }>(
      `select n.lead_id as "leadId", n.template, n.params, n.to_guardian as guardian, l.phone, l.guardian_phone as parent, l.opted_out as stopped, l.whatsapp_consent_at is not null as agreed, n.due_at < $3::timestamptz - interval '2 days' as stale
       from nudges n join leads_crm l on l.id = n.lead_id where n.tenant_id = $1 and n.id = $2 and n.status = 'scheduled' for update of n skip locked`, [tenantId, id, now.toISOString()]);
    if (!n) return null;
    const offer = WA_TEMPLATES[n.template].category === "marketing", to = n.guardian ? n.parent : n.phone;
    const why = !to ? "There is no number" : n.stopped ? "The customer opted out" : offer && !n.agreed ? "The customer has not agreed to offers" : n.stale ? "It is too late to be useful" : null;
    if (!why && offer && !friendlyHour(now)) return null;
    // One offer a day at most, whatever the reasons.
    if (!why && offer && (await tx.query("select 1 from nudges where tenant_id = $1 and lead_id = $2 and status = 'sent' and sent_at > $3::timestamptz - interval '20 hours' and template = any($4::text[])", [tenantId, n.leadId, now.toISOString(), Object.keys(WA_TEMPLATES).filter((k) => WA_TEMPLATES[k as TemplateName].category === "marketing")])).length) {
      await tx.query("update nudges set due_at = $3::timestamptz + interval '1 day' where tenant_id = $1 and id = $2", [tenantId, id, now.toISOString()]); return null;
    }
    await tx.query("update nudges set status = $3, reason = $4, sent_at = case when $3 = 'sent' then $5::timestamptz end where tenant_id = $1 and id = $2", [tenantId, id, why ? "cancelled" : "sent", why, now.toISOString()]);
    return why ? null : addTemplate(tx, tenantId, n.leadId, n.template, n.params, n.guardian ? n.parent! : undefined);
  });
  if (messageId) await deliver(tenantId, messageId);
  return !!messageId;
}

type Row = Record<string, unknown> & { leadId: string };
/** Looks for people worth writing to today. Everything here can run many times a day: each reference is planned once. */
export async function planNudges(tenantId: string, now = new Date()): Promise<number> {
  const today = istDay(now);
  return as(bot(tenantId), async (tx) => {
    const t = await tenantOf(tx, tenantId), due = now;
    let made = 0;
    const plan = async (n: Nudge) => { if (await planNudge(tx, tenantId, { due, ...n })) made++; };

    if (t.growth.winback && t.modules.crm) for (const r of await tx.query<Row & { days: number; last: string }>(
      // A three-day window, so switching this on does not write to every old customer at once.
      `select x.lead_id as "leadId", ($2::date - x.last) as days, x.last::text as last from (
         select lead_id, max(d) as last from (select lead_id, (created_at at time zone 'Asia/Kolkata')::date as d from orders where tenant_id = $1 and status = 'DELIVERED' union all select lead_id, day from appointments where tenant_id = $1 and status = 'done') a where lead_id is not null group by lead_id) x
       join leads_crm l on l.id = x.lead_id where not l.opted_out and l.whatsapp_consent_at is not null and (($2::date - x.last) between 30 and 32 or ($2::date - x.last) between 60 and 62 or ($2::date - x.last) between 90 and 92) limit 500`, [tenantId, today])) {
      const step = Math.floor(r.days / 30) * 30, ref = `winback:${r.leadId}:${r.last}:${step}`;
      if ((await tx.query("select 1 from nudges where tenant_id = $1 and ref = $2", [tenantId, ref])).length) continue;
      const percent = t.growth.winbackPercent;
      const offer = percent ? `${percent}% off with code ${(await giveCoupon(tx, tenantId, { leadId: r.leadId, reason: "winback", kind: "percent", value: percent, days: 14, label: `Come back after ${step} days` })).code}.` : "We would be glad to see you again.";
      await plan({ leadId: r.leadId, kind: "winback", ref, template: "accelsmb_winback", params: [t.name, offer, t.modules.ordering ? `${t.url}/order` : t.url] });
    }
    if (t.features.includes("memberships")) for (const r of await tx.query<Row & { id: string; plan: string; ends: string; left: number }>(
      `select m.lead_id as "leadId", m.id, m.plan, to_char(m.expires_on, 'DD Mon YYYY') as ends, (m.expires_on - $2::date) as left from memberships m where m.tenant_id = $1 and m.status = 'active' and (m.expires_on - $2::date) in (7, 1, 0, -3)
         and not exists (select 1 from memberships n where n.lead_id = m.lead_id and n.status = 'active' and n.expires_on > m.expires_on) limit 500`, [tenantId, today])) {
      const { renewalInvoice } = await import("./bills");
      await plan({ leadId: r.leadId, kind: "renewal", ref: `renewal:${r.id}:${r.left}`, template: "accelsmb_renewal", params: [t.name, r.plan, r.ends, `${t.url}/bill/${await renewalInvoice(tx, tenantId, r.id)}`] });
    }
    if (t.features.includes("memberships")) for (const r of await tx.query<Row & { days: number; last: string }>(
      `select m.lead_id as "leadId", $2::date - greatest(max(m.starts_on), max(c.day)) as days, greatest(max(m.starts_on), max(c.day))::text as last from memberships m left join checkins c on c.lead_id = m.lead_id
       where m.tenant_id = $1 and m.status = 'active' and $2::date between m.starts_on and m.expires_on group by m.lead_id having $2::date - greatest(max(m.starts_on), max(c.day)) between $3 and $3 + 2 limit 500`, [tenantId, today, t.growth.absentDays]))
      await plan({ leadId: r.leadId, kind: "absent", ref: `absent:${r.leadId}:${r.last}`, template: "accelsmb_absent", params: [t.name, String(r.days)] });
    if (t.features.includes("dues")) {
      // An instalment is taken by the bank, so its date moves on by itself. A renewal or a maturity stays until somebody marks it done.
      for (const h of await tx.query<{ id: string; first: string; due: string; every: number }>("select id, first_due_on::text as first, due_on::text as due, every_months as every from holdings where tenant_id = $1 and status = 'active' and due_kind in ('sip','emi') and every_months > 0 and due_on < $2::date for update", [tenantId, today]))
        await tx.query("update holdings set due_on = $3::date, updated_at = now() where tenant_id = $1 and id = $2", [tenantId, h.id, nextDue(h.first, h.every, addDays(today, -1))]);
      for (const [kind, days] of Object.entries(REMIND_DAYS) as [DueKind, number[]][]) for (const r of await tx.query<Row & { id: string; member: string; product: string; ending: string; day: string; shown: string; left: number; locale: Locale }>(
        `select h.lead_id as "leadId", h.id, h.member, h.product, h.number_ending as ending, h.due_on::text as day, to_char(h.due_on, 'DD Mon YYYY') as shown, (h.due_on - $2::date) as left, coalesce(l.locale, $5) as locale from holdings h join leads_crm l on l.id = h.lead_id
         where h.tenant_id = $1 and h.status = 'active' and h.due_kind = $3 and (h.due_on - $2::date) = any($4::int[]) and l.phone is not null and l.whatsapp_consent_at is not null and not l.opted_out limit 500`, [tenantId, today, kind, days, t.locale]))
        await plan({ leadId: r.leadId, kind: "due", ref: `due:${r.id}:${r.day}:${r.left}`, template: "accelsmb_due", params: [t.name, `${r.product}${r.ending ? ` (${translate(r.locale, "ending")} ${r.ending})` : ""}${r.member ? `, ${r.member}` : ""}: ${translate(r.locale, `dk_${kind}`)}`, r.shown] });
    }
    if (t.modules.ordering && t.features.includes("refills")) for (const r of await tx.query<Row & { orderId: string; itemId: string; name: string }>(
      // Three days before the usual pack runs out, unless it was bought again since.
      `select o.lead_id as "leadId", o.id as "orderId", c.id as "itemId", c.name from orders o cross join lateral jsonb_array_elements(o.items) i join catalog_items c on c.tenant_id = o.tenant_id and c.id = (i->>'id')::uuid
       where o.tenant_id = $1 and o.status = 'DELIVERED' and o.lead_id is not null and (c.attributes->>'cycleDays')::int > 3 and $2::date - (o.created_at at time zone 'Asia/Kolkata')::date between (c.attributes->>'cycleDays')::int - 3 and (c.attributes->>'cycleDays')::int
         and not exists (select 1 from orders p where p.lead_id = o.lead_id and p.created_at > o.created_at and p.status <> 'CANCELLED' and p.items @> jsonb_build_array(jsonb_build_object('id', c.id))) limit 500`, [tenantId, today]))
      await plan({ leadId: r.leadId, kind: "refill", ref: `refill:${r.orderId}:${r.itemId}`, template: "accelsmb_refill", params: [t.name, r.name, `${t.url}/order?from=whatsapp&items=${r.itemId}:1`] });
    for (const r of await tx.query<Row & { id: string; days: number }>(
      `select a.lead_id as "leadId", a.id, ($2::date - a.day) as days from appointments a join catalog_items c on c.id = a.item_id where a.tenant_id = $1 and a.status = 'done' and a.lead_id is not null and (c.attributes->>'cycleDays')::int > 0
         and $2::date - a.day between (c.attributes->>'cycleDays')::int and (c.attributes->>'cycleDays')::int + 2 and not exists (select 1 from appointments b where b.lead_id = a.lead_id and b.day > a.day and b.status <> 'cancelled') limit 500`, [tenantId, today]))
      await plan({ leadId: r.leadId, kind: "revisit", ref: `revisit:${r.id}`, template: "accelsmb_revisit", params: [t.name, String(r.days), `${t.url}/book`] });
    for (const r of await tx.query<Row & { id: string; number: string; total: string; due: string; token: string; late: number }>(
      `select lead_id as "leadId", id, bill_number as number, total_paise as total, to_char(due_on, 'DD Mon') as due, token, ($2::date - due_on) as late from bills where tenant_id = $1 and kind = 'invoice' and status = 'sent' and purpose <> 'renewal' and lead_id is not null and ($2::date - due_on) in (1, 4, 8) limit 500`, [tenantId, today])) {
      await plan({ leadId: r.leadId, kind: "invoice", ref: `late:${r.id}:${r.late}`, template: "accelsmb_invoice_late", params: [t.name, r.number, formatPaise(Number(r.total)), r.due, `${t.url}/bill/${r.token}`] });
    }
    return made;
  });
}
/** Three hours before a visit, or the evening before an early one. */
export function reminderTime(start: Date, now = new Date()): Date | null {
  let at = new Date(start.getTime() - 3 * 3_600_000);
  if (Number(istTime(at).slice(0, 2)) < 8) at = atIst(addDays(istDay(start), -1), "19:00");
  return at.getTime() > now.getTime() + 30 * 60_000 ? at : null;
}
export const dueNudges = async (now: Date) => (await getDb()).system((tx) => tx.query<{ id: string; tenantId: string }>(`select x.id, x.tenant_id as "tenantId" from nudges x join tenants t on t.id = x.tenant_id and t.status <> 'suspended' where x.status = 'scheduled' and x.due_at <= $1 order by x.due_at limit 300`, [now.toISOString()]));
