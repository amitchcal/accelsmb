import { istDay, type Principal, type StockBatch, type StockLevel, type batchSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { as, log } from "./common";
import { HttpError, notFound } from "./errors";

/** The count an outlet can sell is the sum of its batches that have not expired. An item with no batches at all is not counted. */
export async function recount(tx: Tx, tenantId: string, outletId: string, itemId: string): Promise<void> {
  await tx.query(
    `insert into node_inventory (tenant_id, node_id, item_id, quantity, in_stock) select $1, $2, $3, s.n, s.n > 0 from (select coalesce(sum(quantity) filter (where expires_on is null or expires_on >= $4::date), 0)::int as n from stock_batches where node_id = $2 and item_id = $3) s
     on conflict (node_id, item_id) do update set quantity = excluded.quantity, in_stock = excluded.in_stock, updated_at = now()`, [tenantId, outletId, itemId, istDay()]);
}
export const stockLevels = (who: Principal, id: string, outletId: string): Promise<{ levels: StockLevel[]; batches: StockBatch[] }> => as(who, async (tx) => {
  if (!(await tx.query("select 1 from nodes where tenant_id = $1 and id = $2 and (app_node() is null or id = app_node())", [id, outletId])).length) throw notFound();
  return {
    levels: await tx.query<StockLevel>(`select c.id as "itemId", c.name, c.category, i.quantity, coalesce(i.quantity <= 5, false) as low from catalog_items c left join node_inventory i on i.item_id = c.id and i.node_id = $2 where c.tenant_id = $1 and c.is_active order by coalesce(i.quantity <= 5, false) desc, c.category, c.name`, [id, outletId]),
    batches: await tx.query<StockBatch>(`select b.id, b.item_id as "itemId", c.name, b.batch, b.expires_on::text as "expiresOn", b.quantity, b.expires_on - $3::date as "daysLeft" from stock_batches b join catalog_items c on c.id = b.item_id where b.tenant_id = $1 and b.node_id = $2 and b.quantity > 0 order by b.expires_on nulls last, c.name`, [id, outletId, istDay()]),
  };
});
export const addBatch = (who: Principal, id: string, v: z.output<typeof batchSchema>) => as(who, async (tx) => {
  if (v.expiresOn && v.expiresOn < istDay()) throw new HttpError(400, "invalid", "That date has already passed");
  if (!(await tx.query("select 1 from nodes n, catalog_items c where n.tenant_id = $1 and n.id = $2 and c.tenant_id = $1 and c.id = $3 and (app_node() is null or n.id = app_node())", [id, v.outletId, v.itemId])).length) throw notFound();
  const [b] = await tx.query<{ id: string }>("insert into stock_batches (tenant_id, node_id, item_id, batch, expires_on, quantity) values ($1,$2,$3,$4,$5,$6) returning id", [id, v.outletId, v.itemId, v.batch, v.expiresOn, v.quantity]);
  await recount(tx, id, v.outletId, v.itemId); await log(tx, who, id, "stock.received", v);
  return { id: b!.id };
});
export const countBatch = (who: Principal, id: string, batchId: string, quantity: number) => as(who, async (tx) => {
  const [b] = await tx.query<{ outletId: string; itemId: string }>(`update stock_batches set quantity = $3 where tenant_id = $1 and id = $2 returning node_id as "outletId", item_id as "itemId"`, [id, batchId, quantity]);
  if (!b) throw notFound();
  await recount(tx, id, b.outletId, b.itemId); await log(tx, who, id, "stock.counted", { batchId, quantity });
});

export interface Taken { batchId: string; itemId: string; qty: number }
/** Takes an order's goods from the batches that expire first. Locked in a fixed order, so two orders can never sell the same last packet. */
export async function takeStock(tx: Tx, tenantId: string, outletId: string, items: { id: string; qty: number }[]): Promise<Taken[]> {
  const need = new Map<string, number>(), taken: Taken[] = [];
  for (const i of items) need.set(i.id, (need.get(i.id) ?? 0) + i.qty);
  const rows = await tx.query<{ id: string; itemId: string; quantity: number; good: boolean }>(`select id, item_id as "itemId", quantity, (expires_on is null or expires_on >= $4::date) as good from stock_batches where tenant_id = $1 and node_id = $2 and item_id = any($3::uuid[]) order by item_id, expires_on nulls last, created_at, id for update`, [tenantId, outletId, [...need.keys()], istDay()]);
  for (const [itemId, qty] of need) {
    const own = rows.filter((r) => r.itemId === itemId);
    if (!own.length) continue; // not a counted item
    let left = qty;
    for (const b of own.filter((r) => r.good && r.quantity > 0)) { const n = Math.min(left, b.quantity); if (n) { taken.push({ batchId: b.id, itemId, qty: n }); left -= n; } }
    if (left > 0) throw new HttpError(409, "unavailable", "There is not enough of an item left");
  }
  for (const t of taken) await tx.query("update stock_batches set quantity = quantity - $2 where id = $1", [t.batchId, t.qty]);
  for (const itemId of new Set(taken.map((t) => t.itemId))) await recount(tx, tenantId, outletId, itemId);
  return taken;
}
export async function returnStock(tx: Tx, tenantId: string, outletId: string, taken: Taken[]): Promise<void> {
  for (const t of taken) await tx.query("update stock_batches set quantity = quantity + $2 where id = $1", [t.batchId, t.qty]);
  for (const itemId of new Set(taken.map((t) => t.itemId))) await recount(tx, tenantId, outletId, itemId);
}
