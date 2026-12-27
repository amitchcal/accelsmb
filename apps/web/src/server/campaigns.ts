import { CAMPAIGN_TEMPLATES, istTime, renderTemplate, segmentSchema, templateLocale, type Campaign, type ChangeRequest, type Principal, type Segment, type answerRequestSchema, type campaignSchema, type requestSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { addTemplate, deliver } from "./chat";
import { as, iso, log, staffId, tenantOf } from "./common";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";
import { COST, bot } from "./usage";

/** Only people who agreed to messages and have not opted out can ever be chosen. */
const people = (s: Segment) => {
  const where = ["l.tenant_id = $1", "l.phone is not null", "l.whatsapp_consent_at is not null", "not l.opted_out"], params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace("?", `$${params.length + 1}`)); };
  if (s.stages.length) add("l.stage = any(?::text[])", s.stages);
  if (s.mediums.length) add("l.medium = any(?::text[])", s.mediums);
  if (s.quietDays) add("l.last_interaction_at < now() - make_interval(days => ?::int)", s.quietDays);
  if (s.club) where.push("l.club_joined_at is not null");
  return { from: `leads_crm l where ${where.join(" and ")}`, params };
};
export const countPeople = (who: Principal, id: string, s: Segment) => as(who, async (tx) => { const q = people(s), [r] = await tx.query<{ n: number }>(`select count(*)::int as n from ${q.from}`, [id, ...q.params]); return { people: r!.n, costPaise: Math.round(r!.n * COST.whatsapp.marketing) }; });

/** The first blank is always the business's own name. */
const blanks = async (tx: Tx, id: string, params: string[]) => [(await tenantOf(tx, id)).name, ...params];
const needed: Record<(typeof CAMPAIGN_TEMPLATES)[number], number> = { accelsmb_campaign_offer: 3, accelsmb_campaign_festival: 2, accelsmb_campaign_news: 1 };
export const listCampaigns = (who: Principal, id: string): Promise<Campaign[]> => as(who, async (tx) => {
  const t = await tenantOf(tx, id);
  const rows = await tx.query<Omit<Campaign, "preview"> & { params: string[]; segment: unknown }>(
    `select c.id, c.name, c.template, c.params, c.segment, c.status, c.send_at as "sendAt", c.note, c.created_at as "createdAt", (select name from tenant_users u where u.id = c.approved_by) as "approvedBy",
       (select count(*)::int from campaign_recipients r where r.campaign_id = c.id) as people, (select count(*)::int from campaign_recipients r where r.campaign_id = c.id and r.status = 'sent') as sent,
       (select count(*)::int from campaign_recipients r join messages m on m.id = r.message_id where r.campaign_id = c.id and m.status = 'read') as read,
       (select count(*)::int from orders o where o.coupon_id = c.coupon_id and o.status not in ('CANCELLED','REJECTED')) as orders,
       (select coalesce(sum(o.total_paise), 0)::float8 from orders o where o.coupon_id = c.coupon_id and o.status not in ('CANCELLED','REJECTED')) as "salesPaise"
     from campaigns c where c.tenant_id = $1 order by c.created_at desc limit 100`, [id]);
  const out: Campaign[] = [];
  for (const { params, segment, ...c } of rows) {
    const q = people(segmentSchema.parse(segment)), before = ["draft", "waiting", "approved"].includes(c.status);
    out.push({ ...c, sendAt: iso(c.sendAt)!, createdAt: iso(c.createdAt)!, people: before ? (await tx.query<{ n: number }>(`select count(*)::int as n from ${q.from}`, [id, ...q.params]))[0]!.n : c.people, preview: renderTemplate(c.template, templateLocale(t.locale), [t.name, ...params]) });
  }
  return out;
});
export async function createCampaign(who: Principal, id: string, v: z.output<typeof campaignSchema>) {
  const out = await as(who, async (tx) => {
    const t = await tenantOf(tx, id);
    if (!t.modules.campaigns) throw new HttpError(409, "not_set_up", "Campaigns are switched off for this client");
    if (v.params.length !== needed[v.template]) throw new HttpError(400, "invalid", "Fill in every blank of the message");
    if (v.couponId && !(await tx.query("select 1 from coupons where tenant_id = $1 and id = $2 and lead_id is null", [id, v.couponId])).length) throw notFound();
    const [c] = await tx.query<{ id: string }>("insert into campaigns (tenant_id, name, template, params, segment, coupon_id, status, send_at, created_by) values ($1,$2,$3,$4,$5,$6,'waiting',coalesce($7::timestamptz, now()),$8) returning id", [id, v.name, v.template, JSON.stringify(v.params), JSON.stringify(v.segment), v.couponId, v.sendAt, staffId(who)]);
    await log(tx, who, id, "campaign.created", { campaignId: c!.id });
    return { id: c!.id };
  });
  await alertBusiness(id, "alertCampaign", v.name, "/app/campaigns");
  return out;
}
/** The client says yes or no. The agency cannot do it for them, and neither can staff tied to one outlet. */
export const decideCampaign = (who: Principal, id: string, campaignId: string, v: { approve: boolean; note: string }) => as(who, async (tx) => {
  if (who.role === "agency_admin" || who.nodeId) throw forbidden();
  const [c] = await tx.query("update campaigns set status = $3, note = $4, approved_by = case when $5::boolean then $6::uuid end, approved_at = case when $5::boolean then now() end where tenant_id = $1 and id = $2 and status = 'waiting' returning id", [id, campaignId, v.approve ? "approved" : "declined", v.note, v.approve, who.userId]);
  if (!c) throw new HttpError(409, "order_changed", "This campaign was already decided");
  await log(tx, who, id, v.approve ? "campaign.approved" : "campaign.declined", { campaignId });
});
export const cancelCampaign = (who: Principal, id: string, campaignId: string) => as(who, async (tx) => {
  if (!(await tx.query("update campaigns set status = 'cancelled' where tenant_id = $1 and id = $2 and status in ('waiting','approved','sending') returning id", [id, campaignId])).length) throw new HttpError(409, "order_changed", "This campaign has already finished");
  await log(tx, who, id, "campaign.cancelled", { campaignId });
});

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Sends approved campaigns in small groups with a gap between messages, from 9 am to 9 pm, and stops when the month's budget is used up. */
export async function sendCampaigns(now = new Date()): Promise<number> {
  const h = Number(istTime(now).slice(0, 2));
  if (h < 9 || h >= 21) return 0;
  const db = await getDb(), gap = Number(process.env.CAMPAIGN_GAP_MS ?? (process.env.META_WA_ACCESS_TOKEN ? 2000 : 0));
  const due = await db.system((tx) => tx.query<{ id: string; tenantId: string }>(
    `select c.id, c.tenant_id as "tenantId" from campaigns c join tenants t on t.id = c.tenant_id and t.status <> 'suspended' and t.modules->>'campaigns' = 'true' and t.modules->>'crm' = 'true' where c.status in ('approved','sending') and c.send_at <= $1
       and coalesce((select sum(cost_paise) from usage_ledger u where u.tenant_id = t.id and u.recorded_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'), 0) < t.monthly_budget_paise order by c.send_at limit 20`, [now.toISOString()]));
  let sent = 0;
  for (const c of due) try {
    await db.as(bot(c.tenantId), async (tx) => {
      // The list of people is fixed once, when sending starts.
      const [go] = await tx.query<{ segment: unknown }>("update campaigns set status = 'sending' where tenant_id = $1 and id = $2 and status = 'approved' returning segment", [c.tenantId, c.id]);
      if (!go) return;
      const q = people(segmentSchema.parse(go.segment));
      await tx.query(`insert into campaign_recipients (tenant_id, campaign_id, lead_id) select l.tenant_id, $${q.params.length + 2}, l.id from ${q.from} on conflict do nothing`, [c.tenantId, ...q.params, c.id]);
    });
    for (let i = 0; i < 25; i++) {
      const next = await db.as(bot(c.tenantId), async (tx) => {
        const [r] = await tx.query<{ id: string; leadId: string; template: (typeof CAMPAIGN_TEMPLATES)[number]; params: string[]; ok: boolean }>(
          `select r.id, r.lead_id as "leadId", c.template, c.params, (not l.opted_out and l.whatsapp_consent_at is not null) as ok from campaign_recipients r join campaigns c on c.id = r.campaign_id and c.status = 'sending' join leads_crm l on l.id = r.lead_id
           where r.tenant_id = $1 and r.campaign_id = $2 and r.status = 'queued' order by r.id limit 1 for update of r skip locked`, [c.tenantId, c.id]);
        if (!r) { await tx.query("update campaigns set status = 'sent' where tenant_id = $1 and id = $2 and status = 'sending' and not exists (select 1 from campaign_recipients where campaign_id = $2 and status = 'queued')", [c.tenantId, c.id]); return null; }
        const messageId = r.ok ? await addTemplate(tx, c.tenantId, r.leadId, r.template, await blanks(tx, c.tenantId, r.params)) : null;
        await tx.query("update campaign_recipients set status = $3, message_id = $4 where tenant_id = $1 and id = $2", [c.tenantId, r.id, r.ok ? "sent" : "skipped", messageId]);
        return { messageId };
      });
      if (!next) break;
      if (next.messageId) { await deliver(c.tenantId, next.messageId); sent++; if (gap) await pause(gap); }
    }
  } catch (e) { console.error("Campaign failed", e); }
  return sent;
}

// ---- "Request a change" (DFY-04)
const REQUEST = `r.id, r.body, r.audio is not null as "hasAudio", r.status, r.answer, r.created_at as "createdAt", r.updated_at as "updatedAt", (select name from tenant_users u where u.id = r.created_by) as "by"`;
export const listRequests = (who: Principal, id: string): Promise<ChangeRequest[]> => as(who, async (tx) => (await tx.query<ChangeRequest>(`select ${REQUEST} from change_requests r where r.tenant_id = $1 order by (r.status = 'done'), r.created_at desc limit 100`, [id])).map((r) => ({ ...r, createdAt: iso(r.createdAt)!, updatedAt: iso(r.updatedAt)! })));
export const allRequests = (who: Principal): Promise<(ChangeRequest & { tenantId: string; tenantName: string })[]> => as(who, async (tx) => (await tx.query<ChangeRequest & { tenantId: string; tenantName: string }>(`select ${REQUEST}, t.id as "tenantId", t.name as "tenantName" from change_requests r join tenants t on t.id = r.tenant_id order by (r.status = 'done'), r.created_at desc limit 200`)).map((r) => ({ ...r, createdAt: iso(r.createdAt)!, updatedAt: iso(r.updatedAt)! })));
export const createRequest = (who: Principal, id: string, v: z.output<typeof requestSchema>) => as(who, async (tx) => {
  const audio = v.audio ? Buffer.from(v.audio, "base64") : null;
  if (audio && audio.length > 6_000_000) throw new HttpError(413, "invalid", "That recording is too long");
  const [r] = await tx.query<{ id: string }>("insert into change_requests (tenant_id, body, audio, audio_type, created_by) values ($1,$2,$3,$4,$5) returning id", [id, v.body, audio, audio ? v.audioType!.split(";")[0] : null, staffId(who)]);
  return { id: r!.id };
});
export async function answerRequest(who: Principal, id: string, requestId: string, v: z.output<typeof answerRequestSchema>) {
  if (who.role !== "agency_admin") throw forbidden();
  await as(who, async (tx) => { if (!(await tx.query("update change_requests set status = $3, answer = $4, updated_at = now() where tenant_id = $1 and id = $2 returning id", [id, requestId, v.status, v.answer])).length) throw notFound(); });
  await alertBusiness(id, "alertRequest", v.answer, "/app/support");
}
export async function requestAudio(who: Principal, id: string, requestId: string): Promise<Response> {
  const [r] = await as(who, (tx) => tx.query<{ audio: Uint8Array; type: string }>("select audio, audio_type as type from change_requests where tenant_id = $1 and id = $2 and audio is not null", [id, requestId]));
  if (!r) throw notFound();
  return new Response(new Uint8Array(r.audio), { headers: { "content-type": r.type, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}
