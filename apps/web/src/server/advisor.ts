import { istDay, nextDue, profileSchema, registrationsSchema, type Application, type Holding, type Principal, type applicationSchema, type holdingSchema, type updateApplicationSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { as, iso, log } from "./common";
import { notFound } from "./errors";

const mustBeCustomer = async (tx: Tx, id: string, leadId: string) => { if (!(await tx.query("select 1 from leads_crm where tenant_id = $1 and id = $2", [id, leadId])).length) throw notFound(); };
const changed = (rows: unknown[]) => { if (!rows.length) throw notFound(); };

/** Everything held, the nearest dates first (FIN-02, FIN-03). */
export const listHoldings = (who: Principal, id: string): Promise<Holding[]> => as(who, async (tx) => (await tx.query<Holding & { remindedAt: Date | null }>(
  `select h.id, h.lead_id as "leadId", l.name, l.phone, h.member, h.category, h.product, h.provider, h.number_ending as ending, h.amount_paise::float8 as "amountPaise", h.due_kind as "dueKind", h.due_on::text as "dueOn", h.every_months as "everyMonths", (h.due_on - $2::date) as "daysLeft",
     l.whatsapp_consent_at is not null and not l.opted_out and l.phone is not null as "mayRemind", (select max(sent_at) from nudges n where n.tenant_id = h.tenant_id and n.status = 'sent' and starts_with(n.ref, 'due:' || h.id || ':' || h.due_on || ':')) as "remindedAt"
   from holdings h join leads_crm l on l.id = h.lead_id where h.tenant_id = $1 and h.status = 'active' order by h.due_on nulls last, h.created_at, h.id limit 2000`, [id, istDay()])).map((h) => ({ ...h, remindedAt: iso(h.remindedAt) })));
const values = (v: z.output<typeof holdingSchema>) => [v.leadId, v.member, v.category, v.product, v.provider, v.ending, v.amountPaise, v.dueKind, v.dueOn, v.everyMonths];
export const addHolding = (who: Principal, id: string, v: z.output<typeof holdingSchema>) => as(who, async (tx) => {
  await mustBeCustomer(tx, id, v.leadId);
  const [h] = await tx.query<{ id: string }>("insert into holdings (tenant_id, lead_id, member, category, product, provider, number_ending, amount_paise, due_kind, first_due_on, due_on, every_months) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11) returning id", [id, ...values(v)]);
  return h!;
});
export const saveHolding = (who: Principal, id: string, holdingId: string, v: z.output<typeof holdingSchema>) => as(who, async (tx) => {
  await mustBeCustomer(tx, id, v.leadId);
  // The first date is kept while the next one is unchanged.
  changed(await tx.query("update holdings set lead_id = $3, member = $4, category = $5, product = $6, provider = $7, number_ending = $8, amount_paise = $9, due_kind = $10, first_due_on = case when due_on = $11::date then first_due_on else $11::date end, due_on = $11::date, every_months = $12, updated_at = now() where tenant_id = $1 and id = $2 and status = 'active' returning id", [id, holdingId, ...values(v)]));
});
export const closeHolding = (who: Principal, id: string, holdingId: string) => as(who, async (tx) => changed(await tx.query("update holdings set status = 'closed', updated_at = now() where tenant_id = $1 and id = $2 and status = 'active' returning id", [id, holdingId])));

/** Moves a date on: to the next one when it repeats, otherwise the date is finished and the product stays. */
export async function moveDue(tx: Tx, id: string, h: { id: string; first: string; due: string; every: number }): Promise<void> {
  const next = h.every ? nextDue(h.first, h.every, h.due) : null;
  await tx.query("update holdings set due_on = $3::date, updated_at = now() where tenant_id = $1 and id = $2", [id, h.id, next]);
}
export const dueDone = (who: Principal, id: string, holdingId: string) => as(who, async (tx) => {
  const [h] = await tx.query<{ id: string; first: string; due: string; every: number }>("select id, first_due_on::text as first, due_on::text as due, every_months as every from holdings where tenant_id = $1 and id = $2 and status = 'active' and due_on is not null for update", [id, holdingId]);
  if (!h) throw notFound();
  await moveDue(tx, id, h);
});

export const listApplications = (who: Principal, id: string): Promise<Application[]> => as(who, async (tx) => (await tx.query<Application & { createdAt: Date; movedAt: Date }>(
  `select a.id, a.lead_id as "leadId", l.name, l.phone, a.member, a.category, a.product, a.provider, a.stage, a.papers, a.note, a.created_at as "createdAt", a.moved_at as "movedAt" from applications a join leads_crm l on l.id = a.lead_id where a.tenant_id = $1 order by a.moved_at desc, a.id limit 500`, [id])).map((a) => ({ ...a, createdAt: iso(a.createdAt)!, movedAt: iso(a.movedAt)! })));
export const addApplication = (who: Principal, id: string, v: z.output<typeof applicationSchema>) => as(who, async (tx) => {
  await mustBeCustomer(tx, id, v.leadId);
  const [a] = await tx.query<{ id: string }>("insert into applications (tenant_id, lead_id, member, category, product, provider, papers, note) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id", [id, v.leadId, v.member, v.category, v.product, v.provider, JSON.stringify([...new Set(v.papers)].map((name) => ({ name, got: false }))), v.note]);
  return a!;
});
export const updateApplication = (who: Principal, id: string, applicationId: string, v: z.output<typeof updateApplicationSchema>) => as(who, async (tx) => {
  changed(await tx.query("update applications set moved_at = case when $3::text is not null and $3 <> stage then now() else moved_at end, stage = coalesce($3, stage), papers = coalesce($4::jsonb, papers), note = coalesce($5, note) where tenant_id = $1 and id = $2 returning id", [id, applicationId, v.stage ?? null, v.papers ? JSON.stringify(v.papers) : null, v.note ?? null]));
  if (v.stage) await log(tx, who, id, "application.moved", { applicationId, stage: v.stage });
});

export const getRegistrations = (who: Principal, id: string) => as(who, async (tx) => {
  const [t] = await tx.query<{ profile: unknown }>("select profile from tenants where id = $1", [id]);
  if (!t) throw notFound();
  return profileSchema.parse(t.profile).registrations;
});
export const saveRegistrations = (who: Principal, id: string, v: z.output<typeof registrationsSchema>) => as(who, async (tx) => {
  const [t] = await tx.query<{ profile: unknown }>("select profile from tenants where id = $1", [id]);
  if (!t) throw notFound();
  await tx.query("select save_details($1, $2)", [id, JSON.stringify({ ...profileSchema.parse(t.profile), registrations: v.registrations })]);
  await log(tx, who, id, "registrations.saved", { kinds: v.registrations.map((r) => r.kind) });
});
