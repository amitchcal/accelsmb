import { orderingSchema, type CatalogItem, type OrderingSettings, type Outlet, type Principal, type Rider, type outletSchema, type riderSchema } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { getDb } from "./db";
import { forbidden, notFound } from "./errors";

const as = async <T>(who: Principal, fn: (tx: Tx) => Promise<T>) => (await getDb()).as(who, fn);
const log = (tx: Tx, who: Principal, id: string, action: string, detail: unknown) => tx.query("insert into audit_log (tenant_id, actor_id, action, detail) values ($1,$2,$3,$4)", [id, who.userId, action, JSON.stringify(detail)]);

export const OUTLET = `n.id, n.code, n.name, n.is_hq as "isHq", n.is_active as "isActive", n.accepting_orders as accepting, n.address, n.phone, n.lat, n.lng, n.delivery_radius_km::float8 as "radiusKm", n.zone_geojson as zone, n.base_delivery_fee_paise::float8 as "baseFeePaise", n.per_km_fee_paise::float8 as "perKmFeePaise"`;
export const outletsIn = (tx: Tx, id: string) => tx.query<Outlet>(`select ${OUTLET} from nodes n where n.tenant_id = $1 and (app_node() is null or n.id = app_node()) order by n.is_hq desc, n.name, n.id`, [id]);
export const listOutlets = (who: Principal, id: string) => as(who, (tx) => outletsIn(tx, id));

const cols = (v: z.output<typeof outletSchema>) => [v.name, v.address, v.phone, v.lat, v.lng, v.radiusKm, v.zone && JSON.stringify(v.zone), v.baseFeePaise, v.perKmFeePaise, v.isActive];
export const createOutlet = (who: Principal, id: string, v: z.output<typeof outletSchema>) => as(who, async (tx) => {
  const [n] = await tx.query<{ id: string }>(
    `insert into nodes (tenant_id, code, name, address, phone, lat, lng, delivery_radius_km, zone_geojson, base_delivery_fee_paise, per_km_fee_paise, is_active)
     select $1, 'O' || (select count(*) + 1 from nodes where tenant_id = $1) || '-' || substr(gen_random_uuid()::text, 1, 4), $2,$3,$4,$5,$6,$7,$8,$9,$10,$11 returning id`, [id, ...cols(v)]);
  await log(tx, who, id, "outlet.created", { outletId: n!.id });
  return { id: n!.id };
});
export const updateOutlet = (who: Principal, id: string, outletId: string, v: z.output<typeof outletSchema>) => as(who, async (tx) => {
  if (!(await tx.query("update nodes set name=$3, address=$4, phone=$5, lat=$6, lng=$7, delivery_radius_km=$8, zone_geojson=$9, base_delivery_fee_paise=$10, per_km_fee_paise=$11, is_active=$12 where tenant_id=$1 and id=$2 returning id", [id, outletId, ...cols(v)])).length) throw notFound();
  await log(tx, who, id, "outlet.updated", { outletId });
});
/** Staff may pause new orders at a busy or closed outlet. */
export const setAccepting = (who: Principal, id: string, outletId: string, accepting: boolean) => as(who, async (tx) => {
  if (!(await tx.query("update nodes set accepting_orders = $3 where tenant_id = $1 and id = $2 returning id", [id, outletId, accepting])).length) throw notFound();
  await log(tx, who, id, "outlet.accepting", { outletId, accepting });
});

const mine = (who: Principal, outletId: string) => { if (who.nodeId && who.nodeId !== outletId) throw notFound(); };
export const outletCatalog = (who: Principal, id: string, outletId: string): Promise<CatalogItem[]> => { mine(who, outletId); return as(who, async (tx) =>
  (await tx.query<Omit<CatalogItem, "pricePaise"> & { price: string }>(
    `select c.id, c.name, c.category, c.description, c.attributes, c.price_paise as price, c.is_active as "isActive", not exists (select 1 from node_inventory i where i.node_id = $2 and i.item_id = c.id and not i.in_stock) as "inStock"
     from catalog_items c where c.tenant_id = $1 and exists (select 1 from nodes where tenant_id = $1 and id = $2) order by c.category, c.name, c.id`, [id, outletId])).map(({ price, ...c }) => ({ ...c, pricePaise: Number(price) }))); };
export const setOutletStock = (who: Principal, id: string, outletId: string, itemId: string, inStock: boolean) => { mine(who, outletId); return as(who, async (tx) => {
  if (!(await tx.query(
    `insert into node_inventory (tenant_id, node_id, item_id, in_stock) select $1, n.id, c.id, $4 from nodes n, catalog_items c where n.tenant_id = $1 and n.id = $2 and c.tenant_id = $1 and c.id = $3
     on conflict (node_id, item_id) do update set in_stock = excluded.in_stock, updated_at = now() returning 1`, [id, outletId, itemId, inStock])).length) throw notFound();
  await log(tx, who, id, "stock.changed", { outletId, itemId, inStock });
}); };

export const listRiders = (who: Principal, id: string): Promise<Rider[]> => as(who, (tx) => tx.query<Rider>(`select id, name, phone, node_id as "outletId", is_active as "isActive" from riders where tenant_id = $1 order by is_active desc, name, id`, [id]));
/** Outlet staff may add riders for their own outlet only. */
const riderOutlet = async (tx: Tx, who: Principal, id: string, outletId: string | null) => {
  const at = who.nodeId ?? outletId;
  if (at && !(await tx.query("select 1 from nodes where tenant_id = $1 and id = $2", [id, at])).length) throw notFound();
  return at;
};
export const createRider = (who: Principal, id: string, v: z.output<typeof riderSchema>) => as(who, async (tx) => {
  const [r] = await tx.query<{ id: string }>("insert into riders (tenant_id, node_id, name, phone, is_active) values ($1,$2,$3,$4,$5) returning id", [id, await riderOutlet(tx, who, id, v.outletId), v.name, v.phone, v.isActive]);
  return { id: r!.id };
});
export const updateRider = (who: Principal, id: string, riderId: string, v: z.output<typeof riderSchema>) => as(who, async (tx) => {
  if (!(await tx.query("update riders set node_id=$3, name=$4, phone=$5, is_active=$6 where tenant_id=$1 and id=$2 and ($7::uuid is null or node_id = $7) returning id", [id, riderId, await riderOutlet(tx, who, id, v.outletId), v.name, v.phone, v.isActive, who.nodeId])).length) throw notFound();
});

export const getOrdering = (who: Principal, id: string): Promise<OrderingSettings> => as(who, async (tx) => orderingSchema.parse((await tx.query<{ ordering: unknown }>("select ordering from tenants where id = $1", [id]))[0]?.ordering ?? {}));
export const saveOrdering = (who: Principal, id: string, v: OrderingSettings) => as(who, async (tx) => {
  if (who.role !== "agency_admin") throw forbidden();
  if (!(await tx.query("update tenants set ordering = $2, updated_at = now() where id = $1 returning id", [id, JSON.stringify(v)])).length) throw notFound();
  await log(tx, who, id, "ordering.updated", v);
});
