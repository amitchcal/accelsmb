import { addDays, addMonths, figuresShown, istDay, type FeatureChanges, type Figures, type GrowthView, type ModuleFlags, type Principal, type Vertical, type baselineSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { as, log, staffId } from "./common";
import { notFound } from "./errors";
import { sourceReport } from "./sources";
import { withSwitches } from "./switches";

const IST = (c: string) => `(${c} at time zone 'Asia/Kolkata')::date`;
/** This month first, then the ones before it. */
export function monthsBack(n: number, now = new Date()): { month: string; from: string; to: string; complete: boolean }[] {
  const first = `${istDay(now).slice(0, 8)}01`;
  return Array.from({ length: n }, (_, i) => { const from = addMonths(first, -i); return { month: from.slice(0, 7), from, to: addDays(addMonths(from, 1), -1), complete: i > 0 }; });
}
/** Counted from the records, never typed. An order counts once delivered; a bill once paid; a call as missed only if nobody followed it up. */
export async function figuresFor(tx: Tx, id: string, from: string, to: string): Promise<Required<Figures>> {
  const span = "between $2::date and $3::date";
  const [r] = await tx.query<Record<string, string>>(
    `select (select count(*) from leads_crm where tenant_id = $1 and ${IST("created_at")} ${span}) as enquiries,
       (select count(*) from orders where tenant_id = $1 and status = 'DELIVERED' and ${IST("created_at")} ${span}) as orders,
       (select coalesce(sum(total_paise), 0) from orders where tenant_id = $1 and status = 'DELIVERED' and ${IST("created_at")} ${span}) as sales,
       (select coalesce(sum(total_paise), 0) from bills where tenant_id = $1 and kind = 'invoice' and status = 'paid' and ${IST("paid_at")} ${span}) as billed,
       (select count(*) from calls where tenant_id = $1 and direction = 'inbound' and outcome = 'missed' and not recovered and ${IST("created_at")} ${span}) as missed,
       (select count(*) from reviews where tenant_id = $1 and rated_at is not null and ${IST("rated_at")} ${span}) as ratings`, [id, from, to]);
  return { enquiries: Number(r!.enquiries), orders: Number(r!.orders), salesPaise: Number(r!.sales) + Number(r!.billed), missedCalls: Number(r!.missed), ratings: Number(r!.ratings) };
}
export async function growthView(who: Principal, id: string): Promise<GrowthView> {
  const spent = await sourceReport(who, id, 30);
  return as(who, async (tx) => {
    const [t] = await tx.query<{ vertical: Vertical; modules: Partial<ModuleFlags>; changes: FeatureChanges; started: string; figures: Figures | null; targets: Figures | null }>(`select ${IST("t.created_at")}::text as started, t.vertical, t.modules, t.features as changes, b.figures, b.targets from tenants t left join baselines b on b.tenant_id = t.id where t.id = $1`, [id]);
    if (!t) throw notFound();
    const months: GrowthView["months"] = [];
    for (const m of monthsBack(6)) if (m.to >= t.started) months.push({ month: m.month, complete: m.complete && m.from >= t.started, figures: await figuresFor(tx, id, m.from, m.to) });
    const seen = await tx.query<{ medium: GrowthView["sources"][number]["medium"]; n: number }>("select medium, sum(visits)::int as n from site_visits where tenant_id = $1 and day > $2::date - 30 group by 1", [id, istDay()]);
    const [f] = await tx.query<{ enquiries: number; customers: number; repeat: number }>(
      `with buys as (select lead_id, count(*) as n from (select lead_id from orders where tenant_id = $1 and status = 'DELIVERED' and lead_id is not null and created_at > now() - interval '30 days' union all select lead_id from bills where tenant_id = $1 and kind = 'invoice' and status = 'paid' and lead_id is not null and paid_at > now() - interval '30 days') b group by 1),
         ever as (select lead_id, count(*) as n from (select lead_id from orders where tenant_id = $1 and status = 'DELIVERED' union all select lead_id from bills where tenant_id = $1 and kind = 'invoice' and status = 'paid') b where lead_id is not null group by 1)
       select (select count(*)::int from leads_crm where tenant_id = $1 and created_at > now() - interval '30 days') as enquiries, (select count(*)::int from buys) as customers, (select count(*)::int from buys join ever using (lead_id) where ever.n > 1) as repeat`, [id]);
    const all = [...new Set([...seen.map((s) => s.medium), ...spent.map((s) => s.medium)])], sources = all.map((medium) => {
      const s = spent.find((x) => x.medium === medium);
      return { medium, visits: (seen.find((x) => x.medium === medium)?.n ?? 0) + (s?.visits ?? 0), enquiries: s?.leads ?? 0, customers: s?.customers ?? 0, salesPaise: s?.salesPaise ?? 0 };
    }).filter((s) => s.visits || s.enquiries || s.salesPaise).sort((a, b) => b.salesPaise - a.salesPaise || b.enquiries - a.enquiries || b.visits - a.visits);
    return { startedOn: t.started, shown: figuresShown(withSwitches(t).modules), before: t.figures ?? {}, targets: t.targets ?? {}, months, funnel: { visits: seen.reduce((n, s) => n + s.n, 0), ...f! }, sources };
  });
}
export const saveBaseline = (who: Principal, id: string, v: z.output<typeof baselineSchema>) => as(who, async (tx) => {
  await tx.query("insert into baselines (tenant_id, figures, targets, updated_by) values ($1,$2,$3,$4) on conflict (tenant_id) do update set figures = excluded.figures, targets = excluded.targets, updated_at = now(), updated_by = excluded.updated_by", [id, JSON.stringify(v.figures), JSON.stringify(v.targets), staffId(who)]);
  await log(tx, who, id, "baseline.saved", v);
});
