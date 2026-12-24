import { randomBytes } from "node:crypto";
import { formatPaise, renderTemplate, templateLocale, type BriefData, type Locale, type TemplateName } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { alertBusiness } from "./alerts";
import { addTemplate, answer, deliver } from "./chat";
import { getDb } from "./db";
import { isLocal } from "./llm";
import { moveIn, publish } from "./order-moves";
import { checkPayment, refundDue } from "./payments";
import { siteUrl } from "./site-url";
import { bot } from "./usage";
import { sendWhatsApp } from "./whatsapp";

const FOLLOWUP: TemplateName[] = ["accelsmb_followup_1", "accelsmb_followup_2", "accelsmb_followup_3"];

/** Asks one happy or unhappy customer alike. At most once in 90 days, and only people who agreed to WhatsApp messages. */
export async function planReview(tx: Tx, tenantId: string, leadId: string): Promise<boolean> {
  return (await tx.query(
    `insert into reviews (tenant_id, lead_id, token, due_at) select l.tenant_id, l.id, $3, now() + interval '2 hours' from leads_crm l join tenants t on t.id = l.tenant_id
     where l.tenant_id = $1 and l.id = $2 and l.phone is not null and l.whatsapp_consent_at is not null and not l.opted_out and t.modules->>'reviews' = 'true'
       and not exists (select 1 from reviews r where r.lead_id = l.id and r.created_at > now() - interval '90 days') returning id`, [tenantId, leadId, randomBytes(18).toString("base64url")])).length > 0;
}

export const briefData = async (tx: Tx, tenantId: string): Promise<BriefData> => {
  const day = "(date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')";
  const [r] = await tx.query<Omit<BriefData, "salesPaise" | "averageRating"> & { sales: string; avg: string | null }>(
    `select (select count(*)::int from leads_crm where tenant_id = $1 and created_at >= ${day}) as leads,
       (select count(distinct conversation_id)::int from messages where tenant_id = $1 and author = 'customer' and created_at >= ${day}) as chats,
       (select count(*)::int from calls where tenant_id = $1 and created_at >= ${day}) as calls,
       (select count(*)::int from calls where tenant_id = $1 and created_at >= ${day} and outcome = 'missed') as "missedCalls",
       (select count(*)::int from calls where tenant_id = $1 and created_at >= ${day} and recovered) as recovered,
       (select count(*)::int from orders where tenant_id = $1 and created_at >= ${day} and status not in ('REJECTED','CANCELLED')) as orders,
       (select coalesce(sum(total_paise), 0) from orders where tenant_id = $1 and created_at >= ${day} and status not in ('REJECTED','CANCELLED')) as sales,
       (select count(*)::int from reviews where tenant_id = $1 and rated_at >= ${day}) as reviews,
       (select round(avg(rating), 1) from reviews where tenant_id = $1 and rated_at >= ${day}) as avg,
       (select count(*)::int from conversations where tenant_id = $1 and needs_human) as waiting,
       (select count(*)::int from reviews where tenant_id = $1 and ticket = 'open') as tickets`, [tenantId]);
  const { sales, avg, ...rest } = r!;
  return { ...rest, salesPaise: Number(sales), averageRating: avg === null ? null : Number(avg) };
};
const briefLine = (d: BriefData) => `${d.leads} new leads, ${d.chats} chats, ${d.calls} calls (${d.missedCalls} missed), ${d.orders} orders worth ${formatPaise(d.salesPaise)}, ${d.reviews} reviews, ${d.waiting} chats and ${d.tickets} complaints waiting`;

/** Work that happens on time rather than on a click. Safe to run as often as you like, and from two places at once. */
export async function runJobs(now = new Date()): Promise<Record<string, number>> {
  const db = await getDb();
  const done = { replies: 0, sends: 0, followups: 0, reviews: 0, briefs: 0, news: 0, payments: 0, expired: 0, reminders: 0, refunds: 0 };
  const each = async <T extends { tenantId: string }>(rows: T[], count: keyof typeof done, work: (r: T) => Promise<unknown>) => {
    for (const r of rows) try { if ((await work(r)) !== false) done[count]++; } catch (e) { console.error(`Job ${count} failed`, e); }
  };
  type Row = { id: string; tenantId: string };
  const live = `join tenants t on t.id = x.tenant_id and t.status <> 'suspended'`;
  const list = (sql: string, params: unknown[] = []) => db.system((tx) => tx.query<Row>(sql, params));

  await db.system((tx) => tx.query("update messages set status = 'failed', error = 'Sending was interrupted' where status = 'sending' and created_at < now() - interval '10 minutes'"));
  await each(await list(`select x.id, x.tenant_id as "tenantId" from conversations x ${live} where x.mode = 'ai' and x.reply_due_at < now() - interval '20 seconds' limit 50`), "replies", (r) => answer(r.tenantId, r.id));
  await each(await list(`select x.id, x.tenant_id as "tenantId" from messages x ${live} where x.status = 'queued' and x.created_at < now() - interval '20 seconds' order by x.created_at limit 200`), "sends", (r) => deliver(r.tenantId, r.id));

  await each(await list(`select x.id, x.tenant_id as "tenantId" from followups x ${live} where x.status = 'scheduled' and x.due_at <= $1 order by x.due_at limit 200`, [now.toISOString()]), "followups", async (r) => {
    const id = await db.as(bot(r.tenantId), async (tx) => {
      // Locking the row, then checking everything again, means a customer who just replied, bought or opted out is left alone.
      const [f] = await tx.query<{ step: number; leadId: string; name: string; ok: boolean }>(
        `select f.step, f.lead_id as "leadId", t.name, (l.stage in ('new','contacted') and not l.opted_out and l.whatsapp_consent_at is not null and t.modules->>'crm' = 'true' and f.due_at > $3::timestamptz - interval '2 days') as ok
         from followups f join leads_crm l on l.id = f.lead_id join tenants t on t.id = f.tenant_id where f.tenant_id = $1 and f.id = $2 and f.status = 'scheduled' for update of f skip locked`, [r.tenantId, r.id, now.toISOString()]);
      if (!f) return null;
      await tx.query("update followups set status = $3, reason = $4 where tenant_id = $1 and id = $2", [r.tenantId, r.id, f.ok ? "sent" : "cancelled", f.ok ? null : "No longer needed"]);
      return f.ok ? addTemplate(tx, r.tenantId, f.leadId, FOLLOWUP[f.step - 1]!, [f.name]) : null;
    });
    if (!id) return false;
    await deliver(r.tenantId, id);
  });

  await each(await list(`select x.id, x.tenant_id as "tenantId" from reviews x ${live} where x.status = 'scheduled' and x.due_at <= $1 limit 200`, [now.toISOString()]), "reviews", async (r) => {
    const id = await db.as(bot(r.tenantId), async (tx) => {
      const [v] = await tx.query<{ leadId: string | null; token: string; name: string; slug: string; domain: string | null; ok: boolean }>(
        `select v.lead_id as "leadId", v.token, t.name, t.slug, t.custom_domain as domain, coalesce(not l.opted_out and l.whatsapp_consent_at is not null, false) and t.modules->>'reviews' = 'true' as ok
         from reviews v join tenants t on t.id = v.tenant_id left join leads_crm l on l.id = v.lead_id where v.tenant_id = $1 and v.id = $2 and v.status = 'scheduled' for update of v skip locked`, [r.tenantId, r.id]);
      if (!v) return null;
      await tx.query("update reviews set status = $3 where tenant_id = $1 and id = $2", [r.tenantId, r.id, v.ok ? "requested" : "cancelled"]);
      return v.ok ? addTemplate(tx, r.tenantId, v.leadId!, "accelsmb_review", [v.name, `${siteUrl(v)}/review/${v.token}`]) : null;
    });
    if (!id) return false;
    await deliver(r.tenantId, id);
  });

  // Ordering. First ask Razorpay about open payments, so a paid order is never treated as abandoned.
  await each(await list(`select x.provider_order_id as id, x.tenant_id as "tenantId" from payments x ${live} join orders o on o.id = x.order_id where x.status = 'created' and x.provider = 'razorpay' and x.created_at between now() - interval '2 days' and now() - interval '2 minutes' and (o.status = 'PLACED' or o.updated_at > now() - interval '1 hour') limit 100`), "payments", (r) => checkPayment(r.tenantId, r.id));
  await each(await list(`select x.id, x.tenant_id as "tenantId" from orders x ${live} where x.status in ('PLACED','COD_CONFIRM') and x.created_at < $1::timestamptz - interval '30 minutes' limit 200`, [now.toISOString()]), "expired", (r) => db.as(bot(r.tenantId), (tx) => moveIn(tx, r.tenantId, r.id, "CANCELLED", "system", { reason: "Not paid or confirmed within 30 minutes" })));
  await each(await list(`select distinct x.order_id as id, x.tenant_id as "tenantId" from order_events x ${live} where x.published_at is null limit 200`), "news", (r) => publish(r.tenantId, r.id));
  // An order nobody has accepted alerts the outlet again every 3 minutes, for an hour.
  for (const o of await db.system((tx) => tx.query<{ id: string; tenantId: string; outletId: string; number: string }>(
    `update orders x set alerted_at = $1 from tenants t where t.id = x.tenant_id and t.status <> 'suspended' and x.status = 'ACKNOWLEDGED' and x.alerted_at < $1::timestamptz - interval '3 minutes' and x.confirmed_at > $1::timestamptz - interval '1 hour' returning x.id, x.tenant_id as "tenantId", x.node_id as "outletId", x.order_number as number`, [now.toISOString()]))) {
    done.reminders++; await alertBusiness(o.tenantId, "alertOrderWaiting", `#${o.number}`, `/app/orders/${o.id}`, o.outletId);
  }
  await each(await list(`select distinct x.tenant_id as id, x.tenant_id as "tenantId" from payments x ${live} where x.status = 'refund_due' or (x.status = 'refunding' and x.refund_id is null and x.updated_at < now() - interval '10 minutes')`), "refunds", (r) => refundDue(r.tenantId));

  const ist = new Date(now.getTime() + 330 * 60_000), today = ist.toISOString().slice(0, 10);
  if (ist.getUTCHours() >= 21) await each(await list(`select t.id, t.id as "tenantId" from tenants t where t.status <> 'suspended' and not exists (select 1 from daily_briefs b where b.tenant_id = t.id and b.day = $1)`, [today]), "briefs", async ({ tenantId }) => {
    const b = await db.as(bot(tenantId), async (tx) => {
      const data = await briefData(tx, tenantId);
      if (!(await tx.query("insert into daily_briefs (tenant_id, day, data) values ($1,$2,$3) on conflict do nothing returning id", [tenantId, today, JSON.stringify(data)])).length) return null;
      return { line: briefLine(data), to: await tx.query<{ phone: string; locale: Locale; name: string }>("select u.phone, u.locale, t.name from tenant_users u join tenants t on t.id = u.tenant_id where u.tenant_id = $1 and u.gets_brief and u.is_active", [tenantId]) };
    });
    if (!b) return false;
    await alertBusiness(tenantId, "dailyBrief", b.line, "/app");
    // Owners hear from the agency's own number, the one that also sends their sign-in codes.
    for (const u of b.to) {
      const language = templateLocale(u.locale), params = [u.name, b.line];
      const r = await sendWhatsApp(process.env.META_WA_PHONE_NUMBER_ID || null, u.phone, { template: { name: "accelsmb_daily_brief", language, params } });
      if (r.status === "test" && isLocal()) console.log(`\n  9 PM summary (test, not sent) for ${u.phone}: ${renderTemplate("accelsmb_daily_brief", language, params)}\n`);
      if (r.status === "failed") console.error("Daily summary was not sent", r.error);
    }
  });
  return done;
}
