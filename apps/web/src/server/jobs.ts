import { randomBytes } from "node:crypto";
import { formatPaise, istDay, istTime, renderTemplate, templateLocale, type BriefData, type Locale, type TemplateName } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { alertBusiness } from "./alerts";
import { dropUnpaid } from "./bookings";
import { figuresFor } from "./before-after";
import { sendCampaigns } from "./campaigns";
import { addTemplate, answer, deliver } from "./chat";
import { getDb } from "./db";
import { runStep, sendEmail } from "./email";
import { syncGoogle } from "./google";
import { alertAgency, quotaAlerts, writeReports } from "./insights";
import { isLocal } from "./llm";
import { dueNudges, planNudges, sendNudge } from "./nudges";
import { askForPhotos } from "./photos";
import { duePosts, sendDue } from "./posting";
import { dueSearch, readSearch } from "./search";
import { moveIn, publish } from "./order-moves";
import { dueCalls, makeCall } from "./outcalls";
import { checkPayment, refundDue } from "./payments";
import { siteUrl } from "./site-url";
import { bot } from "./usage";
import { sendWhatsApp } from "./whatsapp";

const FOLLOWUP: TemplateName[] = ["accelsmb_followup_1", "accelsmb_followup_2", "accelsmb_followup_3"];

/** Asks one happy or unhappy customer alike. At most once in 90 days, and only people who agreed to WhatsApp messages. */
export async function planReview(tx: Tx, tenantId: string, leadId: string, order?: { id: string; outletId: string }): Promise<boolean> {
  return (await tx.query(
    `insert into reviews (tenant_id, lead_id, token, due_at, order_id, node_id) select l.tenant_id, l.id, $3, now() + interval '2 hours', $4, $5 from leads_crm l join tenants t on t.id = l.tenant_id
     where l.tenant_id = $1 and l.id = $2 and l.phone is not null and l.whatsapp_consent_at is not null and not l.opted_out and t.modules->>'reviews' = 'true'
       and not exists (select 1 from reviews r where r.lead_id = l.id and r.created_at > now() - interval '90 days') returning id`, [tenantId, leadId, randomBytes(18).toString("base64url"), order?.id ?? null, order?.outletId ?? null])).length > 0;
}

export const briefData = async (tx: Tx, tenantId: string): Promise<BriefData> => {
  const day = "(date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')";
  const [r] = await tx.query<Omit<BriefData, "salesPaise" | "averageRating"> & { avg: string | null }>(
    `select (select count(*)::int from leads_crm where tenant_id = $1 and created_at >= ${day}) as leads,
       (select count(distinct conversation_id)::int from messages where tenant_id = $1 and author = 'customer' and created_at >= ${day}) as chats,
       (select count(*)::int from calls where tenant_id = $1 and created_at >= ${day}) as calls,
       (select count(*)::int from calls where tenant_id = $1 and created_at >= ${day} and outcome = 'missed') as "missedCalls",
       (select count(*)::int from calls where tenant_id = $1 and created_at >= ${day} and recovered) as recovered,
       (select count(*)::int from orders where tenant_id = $1 and created_at >= ${day} and status not in ('REJECTED','CANCELLED')) as orders,
       (select count(*)::int from reviews where tenant_id = $1 and rated_at >= ${day}) as reviews,
       (select round(avg(rating), 1) from reviews where tenant_id = $1 and rated_at >= ${day}) as avg,
       (select count(*)::int from conversations where tenant_id = $1 and needs_human) as waiting,
       (select count(*)::int from reviews where tenant_id = $1 and ticket = 'open') as tickets`, [tenantId]);
  // Sales follow the same rule as the month and the reports: delivered orders and paid invoices.
  const { avg, ...rest } = r!, { salesPaise } = await figuresFor(tx, tenantId, istDay(), istDay());
  return { ...rest, salesPaise, averageRating: avg === null ? null : Number(avg) };
};
const briefLine = (d: BriefData) => `${d.leads} new leads, ${d.chats} chats, ${d.calls} calls (${d.missedCalls} missed), ${d.orders} orders, sales of ${formatPaise(d.salesPaise)}, ${d.reviews} reviews, ${d.waiting} chats and ${d.tickets} complaints waiting`;

/** Work that happens on time rather than on a click. Safe to run as often as you like, and from two places at once. */
export async function runJobs(now = new Date()): Promise<Record<string, number>> {
  const db = await getDb();
  const done = { replies: 0, sends: 0, followups: 0, reviews: 0, briefs: 0, news: 0, payments: 0, expired: 0, reminders: 0, refunds: 0, nudges: 0, planned: 0, campaigns: 0, steps: 0, emails: 0, calls: 0, reports: 0, quota: 0, photos: 0, posts: 0, search: 0, google: 0, unpaid: 0, complaints: 0, stock: 0, letters: 0, answers: 0, followUps: 0 };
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
  await each(await list(`select x.provider_order_id as id, x.tenant_id as "tenantId" from payments x ${live} left join orders o on o.id = x.order_id left join bills b on b.id = x.bill_id where x.status = 'created' and x.provider = 'razorpay' and x.created_at between now() - interval '2 days' and now() - interval '2 minutes' and (o.status = 'PLACED' or o.updated_at > now() - interval '1 hour' or b.status = 'sent' or b.updated_at > now() - interval '1 hour') limit 100`), "payments", (r) => checkPayment(r.tenantId, r.id));
  await each(await list(`select x.id, x.tenant_id as "tenantId" from orders x ${live} where x.status in ('PLACED','COD_CONFIRM') and x.created_at < $1::timestamptz - interval '30 minutes' and (not x.needs_rx or x.updated_at < $1::timestamptz - interval '30 minutes') limit 200`, [now.toISOString()]), "expired", (r) => db.as(bot(r.tenantId), (tx) => moveIn(tx, r.tenantId, r.id, "CANCELLED", "system", { reason: "Not paid or confirmed within 30 minutes" })));
  await each(await list(`select distinct x.order_id as id, x.tenant_id as "tenantId" from order_events x ${live} where x.published_at is null limit 200`), "news", (r) => publish(r.tenantId, r.id));
  // An order nobody has accepted alerts the outlet again every 3 minutes, for an hour.
  for (const o of await db.system((tx) => tx.query<{ id: string; tenantId: string; outletId: string; number: string }>(
    `update orders x set alerted_at = $1 from tenants t where t.id = x.tenant_id and t.status <> 'suspended' and x.status = 'ACKNOWLEDGED' and x.alerted_at < $1::timestamptz - interval '3 minutes' and x.confirmed_at > $1::timestamptz - interval '1 hour' returning x.id, x.tenant_id as "tenantId", x.node_id as "outletId", x.order_number as number`, [now.toISOString()]))) {
    done.reminders++; await alertBusiness(o.tenantId, "alertOrderWaiting", `#${o.number}`, `/app/orders/${o.id}`, o.outletId);
  }
  await each(await list(`select distinct x.tenant_id as id, x.tenant_id as "tenantId" from payments x ${live} where x.status = 'refund_due' or (x.status = 'refunding' and x.refund_id is null and x.updated_at < now() - interval '10 minutes')`), "refunds", (r) => refundDue(r.tenantId));

  await growth(now, done, each, list, live);
  const ist = new Date(now.getTime() + 330 * 60_000), today = ist.toISOString().slice(0, 10);
  if (ist.getUTCHours() >= 21) await each(await list(`select t.id, t.id as "tenantId" from tenants t where t.status <> 'suspended' and not exists (select 1 from daily_briefs b where b.tenant_id = t.id and b.day = $1)`, [today]), "briefs", async ({ tenantId }) => {
    const b = await db.as(bot(tenantId), async (tx) => {
      const data = await briefData(tx, tenantId);
      if (!(await tx.query("insert into daily_briefs (tenant_id, day, data) values ($1,$2,$3) on conflict do nothing returning id", [tenantId, today, JSON.stringify(data)])).length) return null;
      return { line: briefLine(data), to: await tx.query<{ phone: string; locale: Locale; name: string }>("select u.phone, u.locale, t.name from tenant_users u join tenants t on t.id = u.tenant_id where u.tenant_id = $1 and u.gets_brief and u.is_active and u.role <> 'operator'", [tenantId]) };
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

type Done = Record<"nudges" | "planned" | "campaigns" | "steps" | "emails" | "calls" | "reports" | "quota" | "photos" | "posts" | "search" | "google" | "unpaid" | "complaints" | "stock" | "letters" | "answers" | "followUps", number>;
type Job = { id: string; tenantId: string };
/** Reminders, campaigns, reports and the rest. Each part looks after itself, so one that fails never holds up the others. */
async function growth(now: Date, done: Done, each: (rows: Job[], count: keyof Done, work: (r: Job) => Promise<unknown>) => Promise<void>, list: (sql: string, params?: unknown[]) => Promise<Job[]>, live: string) {
  const db = await getDb(), part = async (name: string, work: () => Promise<unknown>) => { try { await work(); } catch (e) { console.error(`Job ${name} failed`, e); } };
  const hour = Number(istTime(now).slice(0, 2)), clients = () => list("select id, id as \"tenantId\" from tenants where status <> 'suspended' order by id"), withReports = () => list("select id, id as \"tenantId\" from tenants where status <> 'suspended' and modules->>'insights' = 'true' order by id");

  // A time held for an advance is freed after 20 minutes. Payments were checked just before, so a paid one is never dropped.
  await part("unpaid", async () => each(await list(`select x.id, x.tenant_id as "tenantId" from appointments x ${live} where x.status = 'awaiting_payment' and x.created_at < $1::timestamptz - interval '20 minutes' limit 200`, [now.toISOString()]), "unpaid", (r) => dropUnpaid(r.tenantId, r.id)));
  // Batches that expired overnight stop being sold.
  await part("stock", async () => each(await list(`select distinct x.item_id as id, x.tenant_id as "tenantId" from stock_batches x ${live} join node_inventory i on i.node_id = x.node_id and i.item_id = x.item_id where x.quantity > 0 and x.expires_on < $1::date and i.quantity > (select coalesce(sum(b.quantity), 0) from stock_batches b where b.node_id = x.node_id and b.item_id = x.item_id and (b.expires_on is null or b.expires_on >= $1::date)) limit 500`, [istDay(now)]), "stock", async (r) => {
    const { recount } = await import("./batches");
    await db.as(bot(r.tenantId), async (tx) => { for (const n of await tx.query<{ id: string }>("select distinct node_id as id from stock_batches where tenant_id = $1 and item_id = $2", [r.tenantId, r.id])) await recount(tx, r.tenantId, n.id, r.id); });
  }));
  if (hour >= 9) await part("planned", async () => { for (const c of await clients()) await part("planned", async () => { done.planned += await planNudges(c.tenantId, now); }); });
  await part("nudges", async () => each(await dueNudges(now), "nudges", (r) => sendNudge(r.tenantId, r.id, now)));
  await part("campaigns", async () => { done.campaigns += await sendCampaigns(now); });
  await part("steps", async () => each(await list(`select x.id, x.tenant_id as "tenantId" from sequence_enrolments x ${live} where x.status = 'active' and x.next_at <= $1 and t.modules->>'sequences' = 'true' and t.modules->>'crm' = 'true' order by x.next_at limit 200`, [now.toISOString()]), "steps", (r) => runStep(r.tenantId, r.id, now)));
  await part("emails", async () => each(await list(`select x.id, x.tenant_id as "tenantId" from emails x ${live} where x.status = 'queued' order by x.created_at limit 100`), "emails", (r) => sendEmail(r.tenantId, r.id)));
  await part("calls", async () => each(await dueCalls(now), "calls", (r) => makeCall(r.tenantId, r.id, now)));
  if (hour >= 9) await part("reports", async () => { for (const c of await withReports()) await part("reports", async () => { done.reports += await writeReports(c.tenantId, now); }); });
  if (hour >= 10) await part("photos", async () => each(await list("select id, id as \"tenantId\" from tenants where status <> 'suspended' and modules->>'content' = 'true' order by id"), "photos", (r) => askForPhotos(r.tenantId, now)));
  if (hour >= 10) await part("posts", async () => each(await duePosts(now), "posts", (r) => sendDue(r.tenantId, r.id)));
  // Once a day is enough: Google adds one day at a time.
  if (hour >= 6) await part("search", async () => each(await dueSearch(now), "search", (r) => readSearch(r.tenantId, now)));
  await part("quota", async () => { for (const q of await quotaAlerts()) { done.quota++; await alertAgency(q.level === "hard" ? `${q.name}: monthly budget is used up` : `${q.name}: 80% of the monthly budget is used`, "", `/admin/tenants/${q.tenantId}`); } });
  // A complaint nobody closed in four hours goes to head office once more, and to the agency (FC-10).
  await part("complaints", async () => {
    for (const r of await db.system((tx) => tx.query<{ tenantId: string; name: string; comment: string }>(
      `update reviews x set escalated_at = $1 from tenants t where t.id = x.tenant_id and t.status <> 'suspended' and x.ticket = 'open' and x.escalated_at is null and x.rated_at < $1::timestamptz - interval '4 hours' returning x.tenant_id as "tenantId", t.name, x.comment`, [now.toISOString()]))) {
      done.complaints++; await alertBusiness(r.tenantId, "alertTicketLate", r.comment, "/app/feedback"); await alertAgency(`${r.name}: a complaint is still open`, r.comment.slice(0, 160), "/admin");
    }
  });
  // Letters to companies: answers are read first, so nobody who has just replied gets another one.
  await part("letters", async () => {
    const { readAnswers, sendOutreach } = await import("./outreach"), { remindOrganisations } = await import("./organisations");
    for (const c of await list("select id, id as \"tenantId\" from tenants where status <> 'suspended' and modules->>'corporate' = 'true' order by id")) await part("letters", async () => { done.answers += await readAnswers(c.tenantId, now); done.letters += await sendOutreach(c.tenantId, now); if (hour >= 9) done.followUps += await remindOrganisations(c.tenantId, now); });
  });
  await part("google", async () => each(await list(`select x.id, x.tenant_id as "tenantId" from connections x ${live} where x.provider = 'google' and t.modules->>'google' = 'true' and x.external_id is not null and (x.last_sync_at is null or x.last_sync_at < $1::timestamptz - interval '6 hours') limit 50`, [now.toISOString()]), "google", (r) => syncGoogle(r.tenantId)));
}
