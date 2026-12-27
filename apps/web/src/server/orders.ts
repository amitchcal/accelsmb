import { randomBytes, randomInt } from "node:crypto";
import {
  VERTICAL_PRESETS, type FeatureChanges, isOpen, orderingSchema, profileSchema, resolveOutlet,
  type ItemAttributes, type ModuleFlags, type OrderDetail, type OrderLine, type OrderStatus, type OrderSummary, type Outlet, type PayWith, type Principal, type Quote, type QuoteProblem, type RiderJob, type TrackedOrder, type Vertical,
  type assignSchema, type moveOrderSchema, type placeOrderSchema, type quoteSchema, type riderDeliverSchema,
} from "@accelsmb/core";
import type { Tx } from "@accelsmb/db";
import type { z } from "zod";
import { takeStock } from "./batches";
import { inBackground, saveLead, stopFollowups } from "./chat";
import { tenantOf } from "./common";
import { withSwitches } from "./switches";
import { courierReady } from "./courier";
import { getDb } from "./db";
import { HttpError, notFound } from "./errors";
import { storeFile, tidyPicture } from "./files";
import { isLocal } from "./llm";
import { moveIn, promise, publish } from "./order-moves";
import { outletsIn } from "./outlets";
import { browserPaid, canPayOnline, paymentKeyId, refundDue, settle, startPayment } from "./payments";
import { findCoupon, spendCoupon } from "./rewards";
import { appUrl } from "./site-url";
import { bot } from "./usage";
import { same } from "./whatsapp";

const newToken = () => randomBytes(18).toString("base64url");
const at = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
const spot = (lat: number | null, lng: number | null) => (lat === null || lng === null ? null : { lat, lng });
/** After any change: tell people, and return money if it is owed. */
const after = (tenantId: string, orderId: string) => inBackground(async () => { await publish(tenantId, orderId); await refundDue(tenantId); });

// ---- What a customer may do
async function orderingSite(tx: Tx, id: string) {
  const [row] = await tx.query<{ vertical: Vertical; modules: ModuleFlags; changes: FeatureChanges; profile: unknown; ordering: unknown }>("select vertical, modules, features as changes, profile, ordering from tenants where id = $1 and status <> 'suspended'", [id]), t = row && withSwitches(row);
  if (!t || !t.modules.ordering || !t.modules.website) throw notFound();
  const settings = orderingSchema.parse(t.ordering);
  return { ...t, settings, profile: profileSchema.parse(t.profile), prep: settings.prepMinutes ?? VERTICAL_PRESETS[t.vertical].prepSlaMinutes ?? 45 };
}
type Basket = z.output<typeof quoteSchema>;
/** An order for later must leave time to prepare it, fall within 30 days, and be for an hour when the business is open. */
const laterFits = (s: { profile: { hours: Parameters<typeof isOpen>[0] }; prep: number }, at: Date) => at.getTime() >= Date.now() + (s.prep - 1) * 60_000 && at.getTime() <= Date.now() + 30 * 86_400_000 && isOpen(s.profile.hours, at) !== false;
/** Every price comes from the database; the browser only says which items and how many. */
async function price(tx: Tx, id: string, b: Basket, online: boolean, phone?: string): Promise<Quote & { km: number | null; prep: number; couponId: string | null }> {
  const s = await orderingSite(tx, id), open = (await outletsIn(tx, id)).filter((o) => o.isActive && o.accepting);
  const near = b.fulfilment === "delivery" && b.place ? resolveOutlet(open, b.place) : null;
  const outlet: Outlet | null = b.fulfilment === "delivery" ? near?.outlet ?? null : open.find((o) => o.id === b.outletId) ?? (open.length === 1 ? open[0]! : null);
  const wanted = new Map<string, number>(), picks = new Map<string, { id: string; option: number | undefined; qty: number }>();
  for (const i of b.items) { const k = `${i.id}:${i.option ?? 0}`; picks.set(k, { id: i.id, option: i.option, qty: Math.min(50, (picks.get(k)?.qty ?? 0) + i.qty) }); }
  for (const p of picks.values()) wanted.set(p.id, (wanted.get(p.id) ?? 0) + p.qty);
  const rows = await tx.query<{ id: string; name: string; price: string; ok: boolean; left: number | null; attributes: ItemAttributes }>(
    `select c.id, c.name, c.price_paise as price, c.attributes, (select i.quantity from node_inventory i where i.node_id = $3 and i.item_id = c.id) as left, c.is_active and c.price_paise > 0 and not exists (select 1 from node_inventory i where i.node_id = $3 and i.item_id = c.id and not i.in_stock) as ok
     from catalog_items c where c.tenant_id = $1 and c.id = any($2::uuid[]) order by c.category, c.name, c.id`, [id, [...wanted.keys()], outlet?.id ?? null]);
  const lines = rows.filter((r) => r.ok && (!r.attributes.needsRx || s.features.includes("prescriptions")) && (r.left === null || wanted.get(r.id)! <= r.left)).flatMap((r) => [...picks.values()].filter((p) => p.id === r.id).sort((a, z) => (a.option ?? 0) - (z.option ?? 0)).flatMap((p): OrderLine[] => {
    // An item sold in several sizes always means one of them; without a choice it is the first.
    const sizes = r.attributes.options ?? [], size = sizes[p.option ?? 0];
    if (sizes.length ? !size?.pricePaise : p.option) return [];
    return [size ? { id: r.id, name: `${r.name}, ${size.label}`, qty: p.qty, pricePaise: size.pricePaise, option: p.option ?? 0 } : { id: r.id, name: r.name, qty: p.qty, pricePaise: Number(r.price) }];
  }));
  const needsRx = rows.some((r) => r.attributes.needsRx && lines.some((l) => l.id === r.id));
  const unavailable = [...wanted.keys()].filter((k) => !lines.some((l) => l.id === k));
  const subtotalPaise = lines.reduce((n, l) => n + l.qty * l.pricePaise, 0), feePaise = near?.feePaise ?? 0, km = near?.km ?? null;
  const coupon = b.coupon ? await findCoupon(tx, id, b.coupon, subtotalPaise, phone) : null, discountPaise = coupon?.discountPaise ?? 0, totalPaise = subtotalPaise - discountPaise + feePaise;
  const later = b.scheduledFor ? new Date(b.scheduledFor) : null;
  const problem: QuoteProblem | null = later ? (s.features.includes("preorder") && laterFits(s, later) ? null : "time") : isOpen(s.profile.hours) === false ? "closed" : null;
  const other: QuoteProblem | null = !open.length ? "no_outlet" : b.fulfilment === "delivery" && b.place && !near ? "too_far" : !outlet ? "no_outlet" : unavailable.length ? "unavailable" : subtotalPaise < s.settings.minOrderPaise ? "minimum" : null;
  return {
    problem: problem ?? other, outlet: outlet && { id: outlet.id, name: outlet.name, address: outlet.address, phone: outlet.phone }, lines, unavailable, subtotalPaise, feePaise, discountPaise, couponOk: b.coupon ? !!coupon : null, couponId: coupon?.id ?? null, needsRx, totalPaise, km, prep: s.prep,
    minutes: promise(s.prep, km), minOrderPaise: s.settings.minOrderPaise, cod: s.settings.cod && totalPaise <= s.settings.codMaxPaise, prepaid: online && s.modules.payments && totalPaise >= 100, // Razorpay takes nothing under one rupee
  };
}
export async function quote(id: string, b: Basket): Promise<Quote> {
  const online = await canPayOnline(id), { km: _, prep: __, couponId: ___, ...q } = await (await getDb()).as(bot(id), (tx) => price(tx, id, b, online));
  return q;
}

export async function placeOrder(id: string, v: z.output<typeof placeOrderSchema>, link: string | null = null): Promise<{ token: string; pay: PayWith | null }> {
  const online = await canPayOnline(id), picture = v.prescription ? await tidyPicture(Buffer.from(v.prescription, "base64")) : null;
  const o = await (await getDb()).as(bot(id), async (tx) => {
    // The same tap sent twice waits here, then finds the first one's order.
    await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`${id}:${v.key}`]);
    const [again] = await tx.query<{ id: string; token: string; number: string; total: string; status: string; mode: string }>("select id, token, order_number as number, total_paise as total, status, payment_mode as mode from orders where tenant_id = $1 and request_key = $2", [id, v.key]);
    if (again) return { ...again, isNew: false };
    const q = await price(tx, id, v, online, v.phone), s = await orderingSite(tx, id);
    if (q.problem || !q.outlet) throw new HttpError(409, q.problem ?? "no_outlet", "This order cannot be taken as it stands");
    if (v.fulfilment === "delivery" && !v.place) throw new HttpError(400, "invalid", "Choose the place on the map");
    if (q.couponOk === false) throw new HttpError(409, "coupon", "That code cannot be used for this order");
    if (q.needsRx && !picture) throw new HttpError(409, "prescription", "Add a photo of the prescription");
    if (q.totalPaise !== v.expectedTotalPaise) throw new HttpError(409, "price_changed", "The price has changed. Please look at the total again.");
    if (v.payment === "cod" ? !q.cod : !q.prepaid) throw new HttpError(409, "payment_choice", "That way of paying is not available for this order");
    const [n] = await tx.query<{ phone: number; site: number }>(
      `select count(*) filter (where customer->>'phone' = $2 and created_at > now() - interval '1 hour')::int as phone, count(*)::int as site from orders
       where tenant_id = $1 and status in ('PLACED','COD_CONFIRM','CANCELLED','REJECTED') and confirmed_at is null and created_at > now() - interval '1 hour'`, [id, v.phone]);
    if (n!.phone >= 5 || n!.site >= 200) throw new HttpError(429, "rate_limited", "Too many unfinished orders. Please wait a while.");
    const lead = await saveLead(tx, id, { phone: v.phone, name: v.name, source: v.channel === "pwa" ? "order" : v.channel, consent: v.consent, link });
    await tx.query("update leads_crm set stage = case when stage in ('new','contacted','lost') then 'booked' else stage end where tenant_id = $1 and id = $2", [id, lead.id]);
    await stopFollowups(tx, id, lead.id, "The customer ordered");
    if (q.couponId) await spendCoupon(tx, id, q.couponId);
    const taken = await takeStock(tx, id, q.outlet.id, q.lines), rx = q.needsRx;
    const token = newToken(), customer = { name: v.name, phone: v.phone, address: v.fulfilment === "delivery" ? v.address : "", ...(v.fulfilment === "delivery" && v.place ? v.place : {}), ...(q.km === null ? {} : { km: q.km }), prep: q.prep };
    const [made] = await tx.query<{ id: string; number: string }>(
      `insert into orders (tenant_id, node_id, lead_id, channel, fulfilment, customer, items, subtotal_paise, delivery_fee_paise, total_paise, payment_mode, note, token, confirm_code, request_key, coupon_id, discount_paise, scheduled_for, needs_rx, stock_taken, medium)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,(select medium from source_links where tenant_id = $1 and code = split_part($21, '~', 1))) returning id, order_number as number`,
      [id, q.outlet.id, lead.id, v.channel, v.fulfilment, JSON.stringify(customer), JSON.stringify(q.lines), q.subtotalPaise, q.feePaise, q.totalPaise, v.payment, v.note, token, newToken(), v.key, q.couponId, q.discountPaise, v.scheduledFor, rx, taken.length ? JSON.stringify(taken) : null, link]);
    if (picture) await storeFile(tx, id, { leadId: lead.id, orderId: made!.id, kind: rx ? "prescription" : "photo", mime: "image/webp", bytes: picture });
    await tx.query("insert into order_events (tenant_id, order_id, event_type, payload, published_at) values ($1,$2,'order.PLACED','{\"by\":\"customer\"}', now())", [id, made!.id]);
    if (v.payment === "cod") await moveIn(tx, id, made!.id, rx ? "RX_VERIFICATION" : s.settings.codConfirm ? "COD_CONFIRM" : "ACKNOWLEDGED", "system");
    return { ...made!, token, total: String(q.totalPaise), status: v.payment === "cod" ? "" : "PLACED", mode: v.payment, isNew: true };
  });
  if (o.isNew) await after(id, o.id);
  // If the payment window cannot open now, the order still exists and its page offers to try again.
  const pay = o.mode === "prepaid" && o.status === "PLACED" ? await startPayment(id, { orderId: o.id }, Number(o.number), Number(o.total)).catch(() => null) : null;
  return { token: o.token, pay };
}

type Mine = { id: string; number: string; status: OrderStatus; total: string };
async function mine(tx: Tx, id: string, token: string): Promise<Mine> {
  const [o] = await tx.query<Mine>("select id, order_number as number, status, total_paise as total from orders where tenant_id = $1 and token = $2", [id, token]);
  if (!o) throw notFound();
  return o;
}
const REFUND = `(select case when p.status = 'refunded' then 'done' when p.status = 'refund_failed' then 'failed' when p.status in ('refund_due','refunding') then 'due' end from payments p where p.order_id = o.id order by p.status in ('created'), p.created_at desc limit 1) as refund`;
export async function track(id: string, token: string): Promise<TrackedOrder> {
  return (await getDb()).as(bot(id), async (tx) => {
    const m = await mine(tx, id, token);
    const [o] = await tx.query<Omit<TrackedOrder, "outlet" | "place" | "rider" | "canCancel" | "address"> & { customer: { address?: string; lat?: number; lng?: number }; oname: string; oaddress: string; ophone: string | null; olat: number | null; olng: number | null }>(
      `select o.order_number::float8 as number, o.status, o.fulfilment, o.payment_mode as "paymentMode", o.payment_status as "paymentStatus", ${REFUND}, o.items as lines, o.subtotal_paise::float8 as "subtotalPaise", o.delivery_fee_paise::float8 as "feePaise", o.discount_paise::float8 as "discountPaise", o.scheduled_for as "scheduledFor", o.total_paise::float8 as "totalPaise",
         o.created_at as "createdAt", o.eta_at as "etaAt", o.reason, o.customer, n.name as oname, n.address as oaddress, n.phone as ophone, n.lat as olat, n.lng as olng from orders o join nodes n on n.id = o.node_id where o.tenant_id = $1 and o.id = $2`, [id, m.id]);
    const [f] = await tx.query<{ name: string | null; phone: string | null; code: string | null; lat: number | null; lng: number | null; started: boolean; details: { company?: string; trackingUrl?: string } }>(
      "select r.name, r.phone, f.code, f.lat, f.lng, f.status = 'started' as started, f.details from fulfillments f left join riders r on r.id = f.rider_id where f.tenant_id = $1 and f.order_id = $2 and f.status in ('assigned','started')", [id, m.id]);
    const { customer: c, oname, oaddress, ophone, olat, olng, ...rest } = o!;
    return {
      ...rest, createdAt: at(rest.createdAt)!, etaAt: at(rest.etaAt), scheduledFor: at(rest.scheduledFor), outlet: { name: oname, address: oaddress, phone: ophone, place: spot(olat, olng) }, address: c.address ?? "", place: spot(c.lat ?? null, c.lng ?? null),
      canCancel: ["PLACED", "RX_VERIFICATION", "COD_CONFIRM", "ACKNOWLEDGED"].includes(rest.status),
      rider: f?.started ? { name: f.name ?? f.details.company ?? "", phone: f.phone, code: f.code, place: spot(f.lat, f.lng), trackingUrl: f.details.trackingUrl || null } : null,
    };
  });
}
export async function payAgain(id: string, token: string): Promise<PayWith> {
  const o = await (await getDb()).as(bot(id), (tx) => mine(tx, id, token));
  if (o.status !== "PLACED") throw new HttpError(409, "order_changed", "This order is not waiting for payment");
  return startPayment(id, { orderId: o.id }, Number(o.number), Number(o.total));
}
export async function orderPaid(id: string, token: string, ref: string, paymentId: string, signature: string): Promise<TrackedOrder> {
  const [known] = await (await getDb()).as(bot(id), (tx) => tx.query("select 1 from payments p join orders o on o.id = p.order_id where p.tenant_id = $1 and o.token = $2 and p.provider_order_id = $3", [id, token, ref]));
  if (!known) throw notFound();
  await browserPaid(id, ref, paymentId, signature);
  return track(id, token);
}
/** Stands in for the bank while trying the system on your own computer. It does not exist on a live site, or once real keys are saved. */
export async function practicePay(id: string, token: string): Promise<TrackedOrder> {
  if (!isLocal() || (await paymentKeyId(id))) throw notFound();
  const [p] = await (await getDb()).as(bot(id), (tx) => tx.query<{ ref: string; amount: string }>("select p.provider_order_id as ref, p.amount_paise as amount from payments p join orders o on o.id = p.order_id where p.tenant_id = $1 and o.token = $2 and p.provider = 'practice' order by p.created_at desc limit 1", [id, token]));
  if (!p) throw notFound();
  await settle(id, p.ref, `practice_pay_${randomBytes(9).toString("base64url")}`, Number(p.amount));
  return track(id, token);
}
export async function confirmOrder(id: string, token: string, code: string): Promise<TrackedOrder> {
  const orderId = await (await getDb()).as(bot(id), async (tx) => {
    const o = await mine(tx, id, token), [c] = await tx.query<{ code: string }>("select confirm_code as code from orders where id = $1", [o.id]);
    if (!same(c!.code, code)) throw notFound();
    if (o.status !== "COD_CONFIRM") return null; // opening the link twice is harmless
    await moveIn(tx, id, o.id, "ACKNOWLEDGED", "customer");
    return o.id;
  });
  if (orderId) await after(id, orderId);
  return track(id, token);
}
/** A "yes" on WhatsApp comes from the customer's own number, so it confirms their waiting cash order. */
export async function confirmByReply(id: string, phone: string): Promise<boolean> {
  const orderId = await (await getDb()).as(bot(id), async (tx) => {
    const [o] = await tx.query<{ id: string }>("select id from orders where tenant_id = $1 and customer->>'phone' = $2 and status = 'COD_CONFIRM' order by created_at desc limit 1 for update", [id, phone]);
    if (o) await moveIn(tx, id, o.id, "ACKNOWLEDGED", "customer");
    return o?.id;
  });
  if (orderId) await after(id, orderId);
  return !!orderId;
}
export async function cancelByCustomer(id: string, token: string): Promise<TrackedOrder> {
  const orderId = await (await getDb()).as(bot(id), async (tx) => { const o = await mine(tx, id, token); await moveIn(tx, id, o.id, "CANCELLED", "customer"); return o.id; });
  await after(id, orderId);
  return track(id, token);
}

// ---- What staff may do. The database already limits outlet staff to their own outlet.
const ROW = `o.id, o.order_number::float8 as number, o.status, o.version, o.fulfilment, o.channel, o.node_id as "outletId", n.name as "outletName", o.customer->>'name' as name, o.items, o.total_paise::float8 as "totalPaise", o.payment_mode as "paymentMode", o.payment_status as "paymentStatus", ${REFUND}, o.created_at as "createdAt", o.eta_at as "etaAt", o.scheduled_for as "scheduledFor"`;
const tidy = <T extends OrderSummary>(o: T): T => ({ ...o, name: o.name ?? "", createdAt: at(o.createdAt)!, etaAt: at(o.etaAt), scheduledFor: at(o.scheduledFor) });
/** The latest order of a phone number in the last three days, for "where is my order?" on WhatsApp or a call (FC-12). */
export const orderNews = async (id: string, phone: string) => (await getDb()).as(bot(id), async (tx) => {
  const t = await tenantOf(tx, id);
  const [o] = await tx.query<{ number: string; status: OrderStatus; eta: Date | null; token: string; rider: string | null }>(
    `select o.order_number as number, o.status, o.eta_at as eta, o.token, (select coalesce(r.name, f.details->>'company') from fulfillments f left join riders r on r.id = f.rider_id where f.order_id = o.id and f.status = 'started' limit 1) as rider
     from orders o where o.tenant_id = $1 and o.customer->>'phone' = $2 and o.created_at > now() - interval '3 days' order by (o.status in ('DELIVERED','REJECTED','CANCELLED')), o.created_at desc limit 1`, [id, phone]);
  return o ? { number: Number(o.number), status: o.status, etaAt: ["ACCEPTED", "PACKING", "DISPATCHED", "OUT_FOR_DELIVERY"].includes(o.status) ? at(o.eta) : null, url: `${t.url}/order/${o.token}`, rider: o.rider, locale: t.locale } : null;
});
/** Work in hand first, oldest at the top; then the last day's finished orders. Unpaid baskets are left out. */
export const listOrders = async (who: Principal, id: string): Promise<OrderSummary[]> => (await getDb()).as(who, async (tx) =>
  (await tx.query<OrderSummary>(
    `select ${ROW} from orders o join nodes n on n.id = o.node_id where o.tenant_id = $1 and o.status <> 'PLACED' and not (o.status = 'CANCELLED' and o.confirmed_at is null)
       and (o.status not in ('DELIVERED','REJECTED','CANCELLED') or o.updated_at > now() - interval '24 hours')
     order by (o.status in ('DELIVERED','REJECTED','CANCELLED')), case when o.status in ('DELIVERED','REJECTED','CANCELLED') then -extract(epoch from o.updated_at) else extract(epoch from o.created_at) end limit 300`, [id])).map(tidy));

export const getOrder = async (who: Principal, id: string, orderId: string): Promise<OrderDetail> => { const ready = await courierReady(id); return (await getDb()).as(who, async (tx) => {
  const [o] = await tx.query<OrderSummary & { customer: { phone?: string; address?: string; lat?: number; lng?: number }; note: string; reason: string | null; sub: number; fee: number; discountPaise: number; fileId: string | null; leadId: string | null }>(
    `select ${ROW}, o.customer, o.note, o.reason, o.subtotal_paise::float8 as sub, o.delivery_fee_paise::float8 as fee, o.discount_paise::float8 as "discountPaise", (select f.id from customer_files f where f.order_id = o.id order by f.created_at desc limit 1) as "fileId", o.lead_id as "leadId" from orders o join nodes n on n.id = o.node_id where o.tenant_id = $1 and o.id = $2`, [id, orderId]);
  if (!o) throw notFound();
  const [f] = await tx.query<{ name: string | null; phone: string | null; status: "assigned"; token: string | null; lat: number | null; lng: number | null; seen: Date | null; photo: boolean; details: { company?: string; trackingUrl?: string } }>(
    "select r.name, r.phone, f.status, f.token, f.lat, f.lng, f.located_at as seen, f.photo is not null as photo, f.details from fulfillments f left join riders r on r.id = f.rider_id where f.tenant_id = $1 and f.order_id = $2 order by f.created_at desc, f.id limit 1", [id, orderId]);
  const events = await tx.query<{ type: string; by: string; at: Date }>("select event_type as type, coalesce(payload->>'by', '') as by, created_at as at from order_events where tenant_id = $1 and order_id = $2 order by created_at, id", [id, orderId]);
  const { customer: c, sub, fee, ...rest } = tidy(o), live = f && (f.status === "assigned" || (f.status as string) === "started");
  return {
    ...rest, phone: c.phone ?? "", address: c.address ?? "", place: spot(c.lat ?? null, c.lng ?? null), subtotalPaise: sub, feePaise: fee, canCourier: ready && o.status === "READY_FOR_DISPATCH" && o.fulfilment === "delivery" && o.paymentMode === "prepaid",
    events: events.map((e) => ({ status: e.type.replace("order.", ""), by: e.by, at: at(e.at)! })),
    delivery: f ? { rider: f.name ?? f.details.company ?? "", phone: f.phone, status: f.status, link: live && f.token ? `${appUrl()}/dispatch/${f.token}` : null, trackingUrl: f.details.trackingUrl || null, place: spot(f.lat, f.lng), placeAt: at(f.seen), hasPhoto: f.photo } : null,
  };
}); };
export async function moveOrder(who: Principal, id: string, orderId: string, v: z.output<typeof moveOrderSchema>): Promise<OrderDetail> {
  if (v.to === "DISPATCHED") throw new HttpError(400, "invalid", "Choose a rider to send this order out");
  if ((v.to === "REJECTED" || v.to === "CANCELLED") && !v.reason) throw new HttpError(400, "invalid", "Say why");
  await (await getDb()).as(who, async (tx) => {
    // The answer to a prescription is given where the picture is, so it is always recorded who checked it.
    const [o] = await tx.query("select 1 from orders where tenant_id = $1 and id = $2 and status = 'RX_VERIFICATION'", [id, orderId]);
    if (o && v.to !== "CANCELLED") throw new HttpError(409, "prescription", "Check the prescription first");
    await moveIn(tx, id, orderId, v.to, "staff", { version: v.version, reason: v.reason, by: who.name });
  });
  await after(id, orderId);
  return getOrder(who, id, orderId);
}
export async function assignOrder(who: Principal, id: string, orderId: string, v: z.output<typeof assignSchema>): Promise<OrderDetail> {
  await (await getDb()).as(who, async (tx) => {
    const [o] = await tx.query<{ status: OrderStatus; outletId: string }>(`select status, node_id as "outletId" from orders where tenant_id = $1 and id = $2 for update`, [id, orderId]);
    if (!o) throw notFound();
    if ("riderId" in v && !(await tx.query("select 1 from riders where tenant_id = $1 and id = $2 and is_active and (node_id is null or node_id = $3)", [id, v.riderId, o.outletId])).length) throw notFound();
    // Another rider takes over: the first one's link stops working.
    if (o.status === "DISPATCHED") await tx.query("update fulfillments set status = 'cancelled', finished_at = now() where tenant_id = $1 and order_id = $2 and status = 'assigned'", [id, orderId]);
    else await moveIn(tx, id, orderId, "DISPATCHED", "staff", { by: who.name });
    if ("riderId" in v) await tx.query("insert into fulfillments (tenant_id, order_id, provider, status, rider_id, token, code) values ($1,$2,'inhouse','assigned',$3,$4,$5)", [id, orderId, v.riderId, newToken(), String(randomInt(0, 10_000)).padStart(4, "0")]);
    else await tx.query("insert into fulfillments (tenant_id, order_id, provider, status, details) values ($1,$2,'other','assigned',$3)", [id, orderId, JSON.stringify(v)]);
  });
  await after(id, orderId);
  return getOrder(who, id, orderId);
}
export async function deliveryPhoto(who: Principal, id: string, orderId: string): Promise<Response> {
  const [f] = await (await getDb()).as(who, (tx) => tx.query<{ photo: Uint8Array }>("select photo from fulfillments where tenant_id = $1 and order_id = $2 and photo is not null order by created_at desc limit 1", [id, orderId]));
  if (!f) throw notFound();
  return new Response(new Uint8Array(f.photo), { headers: { "content-type": "image/webp", "cache-control": "private, no-store" } });
}

// ---- What a rider may do. The link itself is the key; it opens one delivery and dies with it.
async function delivery(token: string): Promise<{ id: string; tenantId: string; orderId: string; status: string }> {
  const [f] = await (await getDb()).system((tx) => tx.query<{ id: string; tenantId: string; orderId: string; status: string }>(
    `select f.id, f.tenant_id as "tenantId", f.order_id as "orderId", f.status from fulfillments f join tenants t on t.id = f.tenant_id where f.token = $1 and t.status <> 'suspended' and f.created_at > now() - interval '2 days'`, [token]));
  if (!f) throw notFound();
  return f;
}
export async function riderJob(token: string): Promise<RiderJob> {
  const f = await delivery(token);
  return (await getDb()).as(bot(f.tenantId), async (tx) => {
    const [o] = await tx.query<{ business: string; locale: RiderJob["locale"]; number: number; customer: { name: string; phone: string; address?: string; lat?: number; lng?: number }; note: string; items: OrderLine[]; total: number; mode: string; oname: string; oaddress: string; ophone: string | null }>(
      "select t.name as business, t.default_locale as locale, o.order_number::float8 as number, o.customer, o.note, o.items, o.total_paise::float8 as total, o.payment_mode as mode, n.name as oname, n.address as oaddress, n.phone as ophone from orders o join tenants t on t.id = o.tenant_id join nodes n on n.id = o.node_id where o.tenant_id = $1 and o.id = $2", [f.tenantId, f.orderId]);
    const live = f.status === "assigned" || f.status === "started", c = o!.customer;
    return {
      business: o!.business, locale: o!.locale, number: o!.number, status: f.status as RiderJob["status"], outlet: { name: o!.oname, address: o!.oaddress, phone: o!.ophone },
      // The customer's details disappear from the link once the work is over.
      name: live ? c.name : "", phone: live ? c.phone : "", address: live ? c.address ?? "" : "", place: live ? spot(c.lat ?? null, c.lng ?? null) : null, note: live ? o!.note : "",
      items: o!.items.map(({ name, qty }) => ({ name, qty })), collectPaise: live && o!.mode === "cod" ? o!.total : 0,
    };
  });
}
export async function riderStart(token: string): Promise<RiderJob> {
  const f = await delivery(token);
  if (f.status === "assigned") { await (await getDb()).as(bot(f.tenantId), (tx) => moveIn(tx, f.tenantId, f.orderId, "OUT_FOR_DELIVERY", "rider")); await after(f.tenantId, f.orderId); }
  return riderJob(token);
}
export async function riderPlace(token: string, lat: number, lng: number): Promise<void> {
  const f = await delivery(token);
  await (await getDb()).as(bot(f.tenantId), (tx) => tx.query("update fulfillments set lat = $3, lng = $4, located_at = now() where tenant_id = $1 and id = $2 and status = 'started' and (located_at is null or located_at < now() - interval '4 seconds')", [f.tenantId, f.id, lat, lng]));
}
export async function riderDeliver(v: z.output<typeof riderDeliverSchema>): Promise<RiderJob> {
  const f = await delivery(v.token), db = await getDb(), who = bot(f.tenantId);
  let photo: Buffer | null = null;
  if (v.photo) {
    const { default: sharp } = await import("sharp");
    photo = await sharp(Buffer.from(v.photo, "base64"), { limitInputPixels: 60_000_000 }).rotate().resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true }).webp({ quality: 70 }).toBuffer().catch(() => { throw new HttpError(400, "invalid", "That file is not a picture"); });
  }
  // A wrong code must be counted, so the answer is returned rather than thrown inside the transaction.
  const result = await db.as(who, async (tx) => {
    await tx.query("select 1 from orders where tenant_id = $1 and id = $2 for update", [f.tenantId, f.orderId]);
    const [d] = await tx.query<{ status: string; code: string | null; tries: number }>("select status, code, code_attempts as tries from fulfillments where tenant_id = $1 and id = $2 for update", [f.tenantId, f.id]);
    if (d!.status === "delivered") return "done";
    if (d!.status !== "started") return "not_started";
    if (photo) await tx.query("update fulfillments set photo = $3 where tenant_id = $1 and id = $2", [f.tenantId, f.id, photo]);
    else if (d!.tries >= 5) return "locked";
    else if (!same(d!.code ?? "", v.code ?? "")) { await tx.query("update fulfillments set code_attempts = code_attempts + 1 where tenant_id = $1 and id = $2", [f.tenantId, f.id]); return "wrong"; }
    await moveIn(tx, f.tenantId, f.orderId, "DELIVERED", "rider");
    return "moved";
  });
  if (result === "wrong") throw new HttpError(409, "wrong_code", "That is not the customer's code");
  if (result === "locked") throw new HttpError(409, "code_locked", "Too many wrong codes. Take a photo of the delivery instead.");
  if (result === "not_started") throw new HttpError(409, "order_changed", "Start the delivery first");
  if (result === "moved") await after(f.tenantId, f.orderId);
  return riderJob(v.token);
}

/** Outlets a customer may collect from, for the order page. */
export const pickupPlaces = async (id: string) => (await getDb()).as(bot(id), async (tx) => (await outletsIn(tx, id)).filter((o) => o.isActive).map((o) => ({ id: o.id, name: o.name, address: o.address, place: spot(o.lat, o.lng) })));
