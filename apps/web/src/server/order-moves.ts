import { canMove, formatPaise, isFinished, istTime, type Fulfilment, type OrderActor, type OrderStatus } from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import { alertBusiness } from "./alerts";
import { returnStock, type Taken } from "./batches";
import { addTemplate, deliver } from "./chat";
import { getDb } from "./db";
import { HttpError, notFound } from "./errors";
import { planReview } from "./jobs";
import { reward } from "./rewards";
import { siteUrl } from "./site-url";
import { bot } from "./usage";

/** Kitchen time plus riding time: about 4 minutes a kilometre and 5 to hand over. */
export const promise = (prepMinutes: number, km: number | null) => prepMinutes + (km === null ? 0 : Math.ceil(km * 4) + 5);

/**
 * The only way an order changes state. The row is locked, the step is checked, and the event is written in the same
 * transaction, so the record and the news about it can never disagree.
 */
export async function moveIn(tx: Tx, tenantId: string, orderId: string, to: OrderStatus, actor: OrderActor, opts: { version?: number; reason?: string; by?: string } = {}): Promise<void> {
  const [o] = await tx.query<{ status: OrderStatus; version: number; fulfilment: Fulfilment; mode: string; payment: string; prep: number | null; km: number | null; outletId: string; couponId: string | null; taken: Taken[] | null }>(
    `select o.node_id as "outletId", o.coupon_id as "couponId", o.stock_taken as taken, o.status, o.version, o.fulfilment, o.payment_mode as mode, o.payment_status as payment, (o.customer->>'prep')::int as prep, (o.customer->>'km')::float8 as km from orders o where o.tenant_id = $1 and o.id = $2 for update`, [tenantId, orderId]);
  if (!o) throw notFound();
  if (opts.version !== undefined && opts.version !== o.version) throw new HttpError(409, "order_changed", "Someone else has just changed this order");
  if (!canMove(o.status, to, actor, o.fulfilment)) throw new HttpError(409, "order_changed", `This order cannot go from ${o.status} to ${to}`);
  await tx.query(
    `update orders set status = $3, version = version + 1, updated_at = now(), reason = case when $4 = '' then reason else $4 end,
       confirmed_at = case when $3 = 'ACKNOWLEDGED' then now() else confirmed_at end, alerted_at = case when $3 = 'ACKNOWLEDGED' then now() else alerted_at end,
       eta_at = case when $3 = 'ACCEPTED' then coalesce(scheduled_for, now() + make_interval(mins => $5)) else eta_at end,
       payment_status = case when $3 = 'DELIVERED' and payment_mode = 'cod' then 'paid' else payment_status end
     where tenant_id = $1 and id = $2`, [tenantId, orderId, to, opts.reason ?? "", promise(o.prep ?? 45, o.fulfilment === "delivery" ? o.km : null)]);
  await tx.query("insert into order_events (tenant_id, order_id, event_type, payload) values ($1,$2,$3,$4)", [tenantId, orderId, `order.${to}`, JSON.stringify({ from: o.status, by: opts.by ?? actor })]);
  // The rider's link and position end with the delivery.
  if (isFinished(to) || to === "READY_FOR_DISPATCH") await tx.query(
    "update fulfillments set status = $3, finished_at = now(), lat = null, lng = null, located_at = null where tenant_id = $1 and order_id = $2 and status in ('assigned','started')", [tenantId, orderId, to === "DELIVERED" ? "delivered" : "cancelled"]);
  if (to === "OUT_FOR_DELIVERY") await tx.query("update fulfillments set status = 'started', started_at = now() where tenant_id = $1 and order_id = $2 and status = 'assigned'", [tenantId, orderId]);
  // The full amount goes back whenever a paid order will not be served.
  if (to === "REJECTED" || to === "CANCELLED") {
    await tx.query("update payments set status = 'refund_due', updated_at = now() where tenant_id = $1 and order_id = $2 and status = 'paid'", [tenantId, orderId]);
    // The customer's code works again, and the goods go back on the shelf.
    if (o.couponId) await tx.query("update coupons set uses = greatest(uses - 1, 0) where tenant_id = $1 and id = $2", [tenantId, o.couponId]);
    if (o.taken?.length) { await returnStock(tx, tenantId, o.outletId, o.taken); await tx.query("update orders set stock_taken = null where tenant_id = $1 and id = $2", [tenantId, orderId]); }
  }
}
const planned = (at: Date) => `${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).format(at)}, ${istTime(at)}`;

type News = { id: string; type: string };
/** Tells people what changed. Messages are queued in the same step that marks the news as told, so each goes out once. */
export async function publish(tenantId: string, orderId: string): Promise<void> {
  const db = await getDb();
  const out = await db.as(bot(tenantId), async (tx) => {
    const news = await tx.query<News>("update order_events set published_at = now() where tenant_id = $1 and order_id = $2 and published_at is null returning id, event_type as type", [tenantId, orderId]);
    if (!news.length) return null;
    const [o] = await tx.query<{ number: string; token: string; code: string | null; total: string; status: string; fulfilment: string; leadId: string | null; outletId: string; eta: Date | null; later: Date | null; business: string; slug: string; domain: string | null }>(
      `select o.order_number as number, o.token, o.confirm_code as code, o.total_paise as total, o.status, o.fulfilment, o.lead_id as "leadId", o.node_id as "outletId", o.eta_at as eta, o.scheduled_for as later, t.name as business, t.slug, t.custom_domain as domain
       from orders o join tenants t on t.id = o.tenant_id where o.tenant_id = $1 and o.id = $2`, [tenantId, orderId]);
    const is = (s: OrderStatus) => news.some((n) => n.type === `order.${s}`), link = `${siteUrl(o!)}/order/${o!.token}`, sends: string[] = [], number = String(o!.number);
    if (o!.leadId) {
      const tell = async (...a: [Parameters<typeof addTemplate>[3], string[]]) => { sends.push(await addTemplate(tx, tenantId, o!.leadId!, ...a)); };
      if (is("COD_CONFIRM") && o!.status === "COD_CONFIRM") await tell("accelsmb_cod_confirm", [o!.business, number, formatPaise(Number(o!.total)), `${link}?confirm=${o!.code}`]);
      if (is("ACCEPTED") && o!.later) await tell("accelsmb_preorder_accepted", [o!.business, number, planned(new Date(o!.later)), link]);
      else if (is("ACCEPTED")) await tell("accelsmb_order_accepted", [o!.business, number, String(Math.max(1, Math.round((new Date(o!.eta!).getTime() - Date.now()) / 60_000))), link]);
      if (is("OUT_FOR_DELIVERY")) await tell("accelsmb_order_out", [o!.business, number, link]);
      if (is("REJECTED") || is("CANCELLED")) await tell("accelsmb_order_cancelled", [o!.business, number]);
      if (is("DELIVERED")) { await tx.query("update leads_crm set stage = 'won', last_interaction_at = now() where tenant_id = $1 and id = $2", [tenantId, o!.leadId]); await planReview(tx, tenantId, o!.leadId, { id: orderId, outletId: o!.outletId }); await reward(tx, tenantId, o!.leadId, Number(o!.total), `order:${orderId}`); }
    }
    return { sends, ring: is("ACKNOWLEDGED"), check: is("RX_VERIFICATION"), body: `#${number}, ${formatPaise(Number(o!.total))}`, outletId: o!.outletId };
  });
  if (!out) return;
  if (out.ring) await alertBusiness(tenantId, "alertOrder", out.body, `/app/orders/${orderId}`, out.outletId);
  if (out.check) await alertBusiness(tenantId, "alertFile", out.body, `/app/orders/${orderId}`, out.outletId);
  for (const id of out.sends) await deliver(tenantId, id);
}
