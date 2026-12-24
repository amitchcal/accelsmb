import { istDay, type LeadExtras, type Member, type Principal, type progressSchema } from "@accelsmb/core";
import type { z } from "zod";
import { as, iso, log, tenantOf } from "./common";
import { HttpError, notFound } from "./errors";
import { planNudge, sendNudge } from "./nudges";

/** Everyone with a plan, those ending soonest first. */
export const listMembers = (who: Principal, id: string): Promise<Member[]> => as(who, async (tx) => tx.query<Member>(
  `select distinct on (l.id) m.id, l.id as "leadId", l.name, l.phone, m.plan, m.expires_on::text as "expiresOn", (m.expires_on - $2::date) as "daysLeft", (select max(day)::text from checkins c where c.lead_id = l.id) as "lastVisit", exists (select 1 from checkins c where c.lead_id = l.id and c.day = $2::date) as "hereToday"
   from memberships m join leads_crm l on l.id = m.lead_id where m.tenant_id = $1 and m.status = 'active' order by l.id, m.expires_on desc`, [id, istDay()]).then((r) => r.sort((a, b) => a.daysLeft - b.daysLeft)));
export const checkIn = (who: Principal, id: string, leadId: string) => as(who, async (tx) => {
  const [m] = await tx.query("select 1 from memberships where tenant_id = $1 and lead_id = $2 and status = 'active' and $3::date between starts_on and expires_on limit 1", [id, leadId, istDay()]);
  if (!m) throw new HttpError(409, "plan_ended", "This person has no running plan");
  await tx.query("insert into checkins (tenant_id, lead_id, day) values ($1,$2,$3) on conflict do nothing", [id, leadId, istDay()]);
});
export async function addProgress(who: Principal, id: string, leadId: string, v: z.output<typeof progressSchema>) {
  const nudge = await as(who, async (tx) => {
    const [l] = await tx.query<{ name: string; parent: string | null }>("select name, guardian_phone as parent from leads_crm where tenant_id = $1 and id = $2", [id, leadId]);
    if (!l) throw notFound();
    const [p] = await tx.query<{ id: string }>("insert into progress_notes (tenant_id, lead_id, title, score, out_of, note) values ($1,$2,$3,$4,$5,$6) returning id", [id, leadId, v.title, v.score, v.outOf, v.note]);
    if (!v.tellParent || !l.parent) return null;
    const t = await tenantOf(tx, id), text = `${v.title}${v.score === null ? "" : `: ${v.score}${v.outOf ? ` / ${v.outOf}` : ""}`}${v.note ? `. ${v.note}` : ""}`;
    return planNudge(tx, id, { leadId, kind: "progress", ref: `progress:${p!.id}`, template: "accelsmb_progress", params: [t.name, l.name, text.replace(/\s+/g, " ").slice(0, 600)], toGuardian: true });
  });
  return { told: nudge ? await sendNudge(id, nudge) : false };
}
export const setGuardian = (who: Principal, id: string, leadId: string, phone: string | null) => as(who, async (tx) => { if (!(await tx.query("update leads_crm set guardian_phone = $3 where tenant_id = $1 and id = $2 returning id", [id, leadId, phone])).length) throw notFound(); });
export const setConsent = (who: Principal, id: string, leadId: string, v: { callConsent?: boolean; dnd?: boolean; emailBasis?: string | null; email?: string }) => as(who, async (tx) => {
  const [l] = await tx.query("select 1 from leads_crm where tenant_id = $1 and id = $2 for update", [id, leadId]);
  if (!l) throw notFound();
  if (v.callConsent !== undefined) await tx.query("update leads_crm set call_consent_at = case when $3::boolean then now() end where tenant_id = $1 and id = $2", [id, leadId, v.callConsent]);
  if (v.dnd !== undefined) await tx.query("update leads_crm set dnd = $3 where tenant_id = $1 and id = $2", [id, leadId, v.dnd]);
  if (v.email !== undefined) await tx.query("update leads_crm set email = nullif($3, '') where tenant_id = $1 and id = $2", [id, leadId, v.email]);
  if (v.emailBasis !== undefined) await tx.query("update leads_crm set email_consent_at = case when $3::text is not null then now() end, email_basis = $3 where tenant_id = $1 and id = $2", [id, leadId, v.emailBasis]);
  await log(tx, who, id, "customer.consent", { leadId, ...v, email: undefined });
});
/** The parts of a customer's record that came with this increment. */
export const leadExtras = (who: Principal, id: string, leadId: string): Promise<LeadExtras> => as(who, async (tx) => {
  const [l] = await tx.query<Omit<LeadExtras, "membership" | "progress" | "bookings" | "bills" | "files" | "nudges">>(
    `select l.medium, k.label as link, l.email, l.guardian_phone as "guardianPhone", l.call_consent_at is not null as "callConsent", l.dnd, l.email_basis as "emailBasis", l.email_opted_out as "emailOptedOut", l.whatsapp_consent_at is not null as "whatsappConsent", l.club_joined_at is not null as club from leads_crm l left join source_links k on k.id = l.link_id where l.tenant_id = $1 and l.id = $2`, [id, leadId]);
  if (!l) throw notFound();
  const by = [id, leadId], dated = <T extends { at: Date | string }>(rows: T[]) => rows.map((r) => ({ ...r, at: iso(r.at)! }));
  const [m] = await tx.query<{ plan: string; expiresOn: string; daysLeft: number; visits: number }>(`select plan, expires_on::text as "expiresOn", expires_on - $3::date as "daysLeft", (select count(*)::int from checkins where lead_id = $2 and day > $3::date - 30) as visits from memberships where tenant_id = $1 and lead_id = $2 and status = 'active' order by expires_on desc limit 1`, [...by, istDay()]);
  return {
    ...l, membership: m ?? null,
    progress: dated(await tx.query<{ title: string; score: number | null; outOf: number | null; note: string; at: string }>(`select title, score::float8 as score, out_of::float8 as "outOf", note, created_at as at from progress_notes where tenant_id = $1 and lead_id = $2 order by created_at desc limit 20`, by)),
    bookings: (await tx.query<{ id: string; what: string; day: string; startsAt: string | null; status: LeadExtras["bookings"][number]["status"] }>(`select a.id, coalesce(nullif(a.service,''), r.name) as what, a.day::text as day, a.starts_at as "startsAt", a.status from appointments a join resources r on r.id = a.resource_id where a.tenant_id = $1 and a.lead_id = $2 order by a.day desc limit 20`, by)).map((a) => ({ ...a, startsAt: iso(a.startsAt) })),
    bills: await tx.query<LeadExtras["bills"][number]>(`select id, kind, bill_number::float8 as number, title, total_paise::float8 as "totalPaise", status from bills where tenant_id = $1 and lead_id = $2 order by created_at desc limit 20`, by),
    files: dated(await tx.query<{ id: string; kind: LeadExtras["files"][number]["kind"]; status: "new" | "approved" | "refused"; at: string }>("select id, kind, status, created_at as at from customer_files where tenant_id = $1 and lead_id = $2 order by created_at desc limit 20", by)),
    nudges: dated(await tx.query<{ kind: string; status: "scheduled" | "sent" | "cancelled"; at: string }>("select kind, status, coalesce(sent_at, due_at) as at from nudges where tenant_id = $1 and lead_id = $2 order by due_at desc limit 20", by)),
  };
});
