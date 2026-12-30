import { contentOn, type ContentResult, addDays, addMonths, istDay, weekday, DAYS, posSaleSchema, type DayClose, type EconomicsRow, type OutletRow, type Principal, type Report, type ReportData, type StaffDay, type cashSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { as, iso, log, staffId, tenantOf } from "./common";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";
import { bot } from "./usage";
import { same } from "./whatsapp";

const IST = (c: string) => `(${c} at time zone 'Asia/Kolkata')::date`;
const month = "date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'";

// ---- Reports (ANA-02)
export async function reportData(tx: Tx, id: string, from: string, to: string): Promise<ReportData> {
  const t = await tenantOf(tx, id), span = `between $2::date and $3::date`;
  const [r] = await tx.query<Record<string, string>>(
    `select (select count(*) from leads_crm where tenant_id = $1 and ${IST("created_at")} ${span}) as leads,
       (select count(distinct conversation_id) from messages where tenant_id = $1 and author = 'customer' and ${IST("created_at")} ${span}) as chats,
       (select count(*) from messages where tenant_id = $1 and author = 'ai' and ${IST("created_at")} ${span}) as "aiReplies",
       (select count(*) from calls where tenant_id = $1 and ${IST("created_at")} ${span}) as calls,
       (select count(*) from calls where tenant_id = $1 and recovered and ${IST("created_at")} ${span}) as recovered,
       (select count(*) from orders where tenant_id = $1 and status = 'DELIVERED' and ${IST("created_at")} ${span}) as orders,
       (select coalesce(sum(total_paise), 0) from orders where tenant_id = $1 and status = 'DELIVERED' and ${IST("created_at")} ${span}) as sales,
       (select coalesce(sum(total_paise), 0) from bills where tenant_id = $1 and kind = 'invoice' and status = 'paid' and ${IST("paid_at")} ${span}) as billed,
       (select count(*) from appointments where tenant_id = $1 and status in ('booked','arrived','serving','done') and day ${span}) as bookings,
       (select count(*) from reviews where tenant_id = $1 and rated_at is not null and ${IST("rated_at")} ${span}) as reviews,
       (select coalesce(round(avg(rating), 1), 0) from reviews where tenant_id = $1 and rated_at is not null and ${IST("rated_at")} ${span}) as rating,
       (select count(*) from google_reviews where tenant_id = $1 and ${IST("reviewed_at")} ${span}) as "googleReviews",
       (select coalesce(sum(total_paise), 0) from pos_sales where tenant_id = $1 and channel in ('swiggy','zomato') and ${IST("sold_at")} ${span}) as aggregator`, [id, from, to]);
  const n = Object.fromEntries(Object.entries(r!).map(([k, v]) => [k, Number(v)])) as Record<string, number>;
  const sources = (await tx.query<{ medium: string; sales: string; leads: number }>(`select coalesce(l.medium, 'other') as medium, count(distinct l.id)::int as leads, coalesce(sum(o.total_paise), 0) as sales from leads_crm l left join orders o on o.lead_id = l.id and o.status = 'DELIVERED' and ${IST("o.created_at")} ${span} where l.tenant_id = $1 and (${IST("l.created_at")} ${span} or o.id is not null) group by 1 order by 3 desc, 2 desc limit 8`, [id, from, to])).map((s) => ({ medium: s.medium as ReportData["sources"][number]["medium"], leads: s.leads, salesPaise: Number(s.sales) }));
  return { from, to, leads: n.leads!, chats: n.chats!, aiReplies: n.aiReplies!, calls: n.calls!, recovered: n.recovered!, orders: n.orders!, salesPaise: n.sales! + n.billed!, bookings: n.bookings!, reviews: n.reviews!, averageRating: n.rating || null, googleReviews: n.googleReviews!, aggregatorPaise: n.aggregator!, commissionPercent: t.growth.commissionPercent, commissionSavedPaise: Math.round((n.sales! * t.growth.commissionPercent) / 100), sources, ...(contentOn(t) ? { content: await contentResults(tx, id, from, to) } : {}) };
}
/** What each piece brought between two days: every page on the website, every post that went out then, and anything older that still brings people (ORG-09). */
export async function contentResults(tx: Tx, id: string, from: string, to: string): Promise<ContentResult[]> {
  const span = "between $2::date and $3::date";
  return (await tx.query<Omit<ContentResult, "salesPaise"> & { sales: string }>(
    `with v as (select content_id as id, sum(visits)::int as n from content_visits where tenant_id = $1 and day ${span} group by 1),
       l as (select first_piece_id as id, count(*)::int as n from leads_crm where tenant_id = $1 and first_piece_id is not null and ${IST("created_at")} ${span} group by 1),
       o as (select l.first_piece_id as id, count(*)::int as n, sum(x.paise) as sales from leads_crm l join (select lead_id, total_paise as paise from orders where tenant_id = $1 and status = 'DELIVERED' and ${IST("created_at")} ${span}
              union all select lead_id, total_paise from bills where tenant_id = $1 and kind = 'invoice' and status = 'paid' and ${IST("paid_at")} ${span}) x on x.lead_id = l.id where l.tenant_id = $1 and l.first_piece_id is not null group by 1)
     select c.id, c.title, c.kind, c.channel, (c.channel = 'website' or exists (select 1 from source_links k where k.content_id = c.id)) as traced, coalesce(v.n, 0) as visits, coalesce(l.n, 0) as leads, coalesce(o.n, 0) as orders, coalesce(o.sales, 0) as sales
     from content_items c left join v on v.id = c.id left join l on l.id = c.id left join o on o.id = c.id
     where c.tenant_id = $1 and (v.n > 0 or l.n > 0 or o.n > 0 or (c.live is not null and ${IST("c.first_live_at")} <= $3::date) or (c.channel <> 'website' and c.posted_at is not null and ${IST("c.posted_at")} ${span})) order by 9 desc, 7 desc, 6 desc, c.title limit 60`, [id, from, to])).map(({ sales, ...r }) => ({ ...r, salesPaise: Number(sales) }));
}
export const listReports = (who: Principal, id: string): Promise<Report[]> => as(who, async (tx) => (await tx.query<Report>(`select id, kind, starts_on::text as "startsOn", data, created_at as "createdAt" from reports where tenant_id = $1 order by starts_on desc, kind limit 60`, [id])).map((r) => ({ ...r, createdAt: iso(r.createdAt)! })));
export const getReport = async (who: Principal, id: string, reportId: string): Promise<Report & { business: string }> => { const r = (await listReports(who, id)).find((x) => x.id === reportId); if (!r) throw notFound(); return { ...r, business: (await as(who, (tx) => tenantOf(tx, id))).name }; };
/** Every Monday from 9 am for the week before, and on the first of the month for the month before. Each is written once. */
export async function writeReports(tenantId: string, now: Date): Promise<number> {
  const today = istDay(now), monday = addDays(today, -DAYS.indexOf(weekday(today))), first = `${today.slice(0, 8)}01`, lastMonth = addMonths(first, -1);
  let made = 0;
  for (const p of [{ kind: "weekly", from: addDays(monday, -7), to: addDays(monday, -1) }, { kind: "monthly", from: lastMonth, to: addDays(first, -1) }]) {
    const fresh = await as(bot(tenantId), async (tx) => {
      if ((await tx.query("select 1 from reports where tenant_id = $1 and kind = $2 and starts_on = $3", [tenantId, p.kind, p.from])).length) return false;
      if ((await tx.query("select 1 from tenants where id = $1 and (created_at at time zone 'Asia/Kolkata')::date > $2::date", [tenantId, p.to])).length) return false; // the client had not started
      return (await tx.query("insert into reports (tenant_id, kind, starts_on, data) values ($1,$2,$3,$4) on conflict do nothing returning id", [tenantId, p.kind, p.from, JSON.stringify(await reportData(tx, tenantId, p.from, p.to))])).length > 0;
    });
    if (fresh) { made++; await alertBusiness(tenantId, p.kind === "weekly" ? "alertWeekly" : "alertMonthly", "", "/app/reports"); }
  }
  return made;
}

// ---- The agency's own profit on each client (ANA-03)
export const economics = (who: Principal): Promise<EconomicsRow[]> => as(who, async (tx) => (await tx.query<Record<string, string>>(
  `select t.id, t.name, t.retainer_paise as retainer, t.monthly_budget_paise as budget, coalesce(sum(u.cost_paise) filter (where u.metric = 'llm_tokens'), 0) as ai, coalesce(sum(u.quantity) filter (where u.metric = 'llm_tokens'), 0) as tokens,
     coalesce(sum(u.cost_paise) filter (where u.metric like 'whatsapp_%'), 0) as whatsapp, coalesce(sum(u.quantity) filter (where u.metric like 'whatsapp_%'), 0) as messages, coalesce(sum(u.cost_paise) filter (where u.metric = 'voice_seconds'), 0) as voice, coalesce(sum(u.quantity) filter (where u.metric = 'voice_seconds'), 0) as seconds,
     coalesce(sum(u.cost_paise), 0) as total from tenants t left join usage_ledger u on u.tenant_id = t.id and u.recorded_at >= ${month} where t.status <> 'suspended' group by t.id order by t.name`)).map((r) => ({
  id: r.id!, name: r.name!, retainerPaise: Number(r.retainer), budgetPaise: Number(r.budget), aiPaise: Math.round(Number(r.ai)), tokens: Number(r.tokens), whatsappPaise: Math.round(Number(r.whatsapp)), messages: Number(r.messages), voicePaise: Math.round(Number(r.voice)), voiceMinutes: Math.round(Number(r.seconds) / 6) / 10, costPaise: Math.round(Number(r.total)), marginPaise: Number(r.retainer) - Math.round(Number(r.total)),
})));
/** Tells the agency once a month at 80% and once at 100% of a client's budget (ADM-03). */
export async function quotaAlerts(): Promise<{ tenantId: string; name: string; level: "soft" | "hard" }[]> {
  return (await getDb()).system((tx) => tx.query<{ tenantId: string; name: string; level: "soft" | "hard" }>(
    `with s as (select t.id, t.name, t.monthly_budget_paise as budget, coalesce(sum(u.cost_paise), 0) as spent from tenants t left join usage_ledger u on u.tenant_id = t.id and u.recorded_at >= ${month} where t.status <> 'suspended' group by t.id),
       n as (insert into quota_alerts (tenant_id, month, level) select s.id, (${month})::date, v.level from s cross join (values ('soft', 0.8), ('hard', 1.0)) v(level, part) where s.budget > 0 and s.spent >= s.budget * v.part on conflict do nothing returning tenant_id, level)
     select n.tenant_id as "tenantId", s.name, n.level from n join s on s.id = n.tenant_id`));
}
/** Every client-side alert goes to the client; this one goes to the agency's own people. */
export async function alertAgency(title: string, body: string, url: string) {
  const { deliverPush } = await import("./push"), subs = await (await getDb()).system((tx) => tx.query<{ id: string; endpoint: string; keys: { p256dh: string; auth: string } }>("select p.id, p.endpoint, p.keys from push_subscriptions p join tenant_users u on u.id = p.user_id where u.role = 'agency_admin' and u.is_active"));
  await deliverPush(subs, { title, body, url });
}

// ---- Outlets side by side, and orders moved from delivery apps to direct (FC-11)
export const outletBoard = (who: Principal, id: string, days: number): Promise<{ outlets: OutletRow[]; commissionPercent: number }> => as(who, async (tx) => {
  const t = await tenantOf(tx, id), since = `now() - make_interval(days => $2)`;
  const rows = await tx.query<Record<string, string>>(
    `select n.id, n.name, (select count(*) from orders o where o.node_id = n.id and o.status = 'DELIVERED' and o.created_at > ${since}) as orders, (select coalesce(sum(total_paise), 0) from orders o where o.node_id = n.id and o.status = 'DELIVERED' and o.created_at > ${since}) as direct,
       (select coalesce(sum(total_paise), 0) from pos_sales p where p.node_id = n.id and p.channel in ('swiggy','zomato') and p.sold_at > ${since}) as apps, (select coalesce(sum(total_paise), 0) from pos_sales p where p.node_id = n.id and p.channel not in ('swiggy','zomato') and p.sold_at > ${since}) as counter,
       (select coalesce(avg(extract(epoch from (a.created_at - o.confirmed_at))), 0) from orders o join order_events a on a.order_id = o.id and a.event_type = 'order.ACCEPTED' where o.node_id = n.id and o.created_at > ${since}) as accept,
       (select count(*) from orders o where o.node_id = n.id and o.status in ('REJECTED','CANCELLED') and o.confirmed_at is not null and o.created_at > ${since}) as lost,
       (select count(*) from reviews r where r.node_id = n.id and r.ticket is not null and r.created_at > ${since}) as complaints, (select coalesce(round(avg(rating), 1), 0) from reviews r where r.node_id = n.id and r.rating is not null and r.created_at > ${since}) as rating
     from nodes n where n.tenant_id = $1 and (app_node() is null or n.id = app_node()) order by 4 desc, n.name`, [id, days]);
  return { commissionPercent: t.growth.commissionPercent, outlets: rows.map((r) => { const direct = Number(r.direct), apps = Number(r.apps); return { id: r.id!, name: r.name!, orders: Number(r.orders), directPaise: direct, appsPaise: apps, counterPaise: Number(r.counter), directShare: direct + apps ? Math.round((direct / (direct + apps)) * 100) : null, acceptSeconds: Math.round(Number(r.accept)), lost: Number(r.lost), complaints: Number(r.complaints), averageRating: Number(r.rating) || null }; }) };
});
/** Sales from the till: Petpooja or Posist through a small connector, or any system that can send this shape. */
export async function tillSales(req: Request, tenantId: string): Promise<{ saved: number; unknownOutlets: string[] }> {
  const want = process.env.POS_WEBHOOK_SECRET, got = req.headers.get("x-accelsmb-secret");
  if (!want || !got || !same(want, got)) throw forbidden();
  const body = (await req.json().catch(() => null)) as { provider?: unknown; sales?: unknown } | null, provider = String(body?.provider ?? "");
  if (!["petpooja", "posist", "other"].includes(provider) || !Array.isArray(body?.sales) || body.sales.length > 500) throw new HttpError(400, "invalid", "Send a provider and up to 500 sales");
  const sales = body.sales.map((s) => { const v = posSaleSchema.safeParse(s); if (!v.success) throw new HttpError(400, "invalid", `${v.error.issues[0]!.path.join(".")}: ${v.error.issues[0]!.message}`); return v.data; });
  return as(bot(tenantId), async (tx) => {
    await tenantOf(tx, tenantId);
    let saved = 0; const unknown = new Set<string>();
    for (const s of sales) {
      const [n] = await tx.query<{ id: string }>("select id from nodes where tenant_id = $1 and (upper(code) = upper($2) or lower(name) = lower($2)) limit 1", [tenantId, s.outletCode]);
      if (!n) { unknown.add(s.outletCode); continue; }
      saved += (await tx.query("insert into pos_sales (tenant_id, node_id, provider, external_id, channel, total_paise, sold_at) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing returning id", [tenantId, n.id, provider, s.externalId, s.channel, s.totalPaise, s.soldAt])).length;
    }
    return { saved, unknownOutlets: [...unknown] };
  });
}

// ---- Staff hours and the day's cash (WF-19)
const outletFor = async (tx: Tx, who: Principal, id: string, outletId: string | null) => { const [n] = await tx.query<{ id: string }>("select id from nodes where tenant_id = $1 and ($2::uuid is null or id = $2) order by is_hq desc limit 1", [id, who.nodeId ?? outletId]); if (!n) throw notFound(); return n.id; };
export const clock = (who: Principal, id: string, on: boolean) => as(who, async (tx) => {
  if (who.role === "agency_admin") throw forbidden();
  if (on) await tx.query("insert into shifts (tenant_id, node_id, user_id) values ($1,$2,$3) on conflict do nothing", [id, await outletFor(tx, who, id, null), who.userId]);
  else await tx.query("update shifts set ended_at = now() where tenant_id = $1 and user_id = $2 and ended_at is null", [id, who.userId]);
});
const cashToday = async (tx: Tx, id: string, outletId: string, day: string) => Number((await tx.query<{ n: string }>(`select coalesce(sum(o.total_paise), 0) as n from orders o join order_events e on e.order_id = o.id and e.event_type = 'order.DELIVERED' where o.tenant_id = $1 and o.node_id = $2 and o.payment_mode = 'cod' and ${IST("e.created_at")} = $3::date`, [id, outletId, day]))[0]!.n);
export const staffDay = (who: Principal, id: string, outletId: string | null): Promise<StaffDay> => as(who, async (tx) => {
  const at = await outletFor(tx, who, id, outletId), day = istDay();
  return {
    outletId: at, onDuty: (await tx.query("select 1 from shifts where tenant_id = $1 and user_id = $2 and ended_at is null", [id, who.userId])).length > 0, expectedPaise: await cashToday(tx, id, at, day),
    shifts: (await tx.query<StaffDay["shifts"][number]>(`select s.id, u.name, s.started_at as "startedAt", s.ended_at as "endedAt" from shifts s join tenant_users u on u.id = s.user_id where s.tenant_id = $1 and s.node_id = $2 and s.started_at > now() - interval '7 days' order by s.started_at desc limit 100`, [id, at])).map((s) => ({ ...s, startedAt: iso(s.startedAt)!, endedAt: iso(s.endedAt) })),
    closes: await tx.query<DayClose>(`select id, day::text as day, expected_paise::float8 as "expectedPaise", counted_paise::float8 as "countedPaise", note, (select name from tenant_users u where u.id = c.closed_by) as "by" from cash_closes c where tenant_id = $1 and node_id = $2 order by day desc limit 31`, [id, at]),
  };
});
export const closeDay = (who: Principal, id: string, v: z.output<typeof cashSchema>) => as(who, async (tx) => {
  const at = await outletFor(tx, who, id, v.outletId), day = istDay();
  const [c] = await tx.query<{ id: string }>("insert into cash_closes (tenant_id, node_id, day, expected_paise, counted_paise, note, closed_by) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing returning id", [id, at, day, await cashToday(tx, id, at, day), v.countedPaise, v.note, staffId(who)]);
  if (!c) throw new HttpError(409, "taken", "Today was already closed for this outlet");
  await log(tx, who, id, "cash.closed", { countedPaise: v.countedPaise });
});
