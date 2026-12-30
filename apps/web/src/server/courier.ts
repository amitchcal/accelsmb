import { createHmac, randomBytes } from "node:crypto";
import type { OrderStatus, Principal } from "@accelsmb/core";
import { alertBusiness } from "./alerts";
import { as } from "./common";
import { getDb } from "./db";
import { HttpError, forbidden, notFound } from "./errors";
import { isLocal } from "./llm";
import { moveIn, publish } from "./order-moves";
import { unseal } from "./secrets";
import { bot } from "./usage";
import { same } from "./whatsapp";

/** One delivery company behind one small set of functions. Another company means another version of `create` and `cancel`. */
const base = () => (process.env.BORZO_LIVE === "1" ? "https://robot-in.borzodelivery.com/api/business/1.8" : "https://robotapitest-in.borzodelivery.com/api/business/1.8");
const keys = async (tenantId: string) => (await (await getDb()).system((tx) => tx.query<{ token: string | null; secret: string | null }>("select borzo_token as token, borzo_callback_secret as secret from tenant_secrets where tenant_id = $1", [tenantId])))[0];
async function borzo<T>(token: string, path: string, body: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(`${base()}${path}`, { method: "POST", headers: { "X-DV-Auth-Token": token, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) }); } catch { throw new HttpError(502, "courier_unavailable", "The delivery company did not answer"); }
  const r = (await res.json().catch(() => null)) as (T & { is_successful?: boolean }) | null;
  if (!res.ok || !r?.is_successful) throw new HttpError(502, "courier_refused", "The delivery company refused this order. Check the address and phone, or use your own rider.");
  return r;
}
export const courierReady = async (tenantId: string) => isLocal() || !!(await keys(tenantId))?.token;

/** Books a courier for a packed order. Without an account it is a rehearsal on your own computer, and refused on a live site. */
export async function bookCourier(who: Principal, id: string, orderId: string): Promise<void> {
  const k = await keys(id), token = k?.token ? unseal(k.token, id) : null;
  if (!token && !isLocal()) throw new HttpError(409, "not_set_up", "No delivery company is connected");
  const o = await as(who, async (tx) => {
    const [o] = await tx.query<{ status: OrderStatus; number: string; customer: { name: string; phone: string; address?: string; lat?: number; lng?: number }; mode: string; oname: string; oaddress: string; ophone: string | null; lat: number | null; lng: number | null; busy: boolean }>(
      `select o.status, o.order_number as number, o.customer, o.payment_mode as mode, n.name as oname, n.address as oaddress, n.phone as ophone, n.lat, n.lng, exists (select 1 from fulfillments f where f.order_id = o.id and f.status in ('assigned','started')) as busy from orders o join nodes n on n.id = o.node_id where o.tenant_id = $1 and o.id = $2`, [id, orderId]);
    return o;
  });
  if (!o) throw notFound();
  if (o.status !== "READY_FOR_DISPATCH" || o.busy) throw new HttpError(409, "order_changed", "Pack the order first");
  // Cash would sit with the courier company, so only orders already paid can go this way.
  if (o.mode === "cod") throw new HttpError(409, "courier_cash", "A cash order needs your own rider");
  if (!o.ophone || !o.oaddress || !o.customer.address) throw new HttpError(409, "invalid", "The outlet needs a phone and an address first");
  let ref = `practice_${randomBytes(6).toString("hex")}`, url = "", costPaise = 0;
  if (token) {
    const spot = (lat?: number | null, lng?: number | null) => (lat && lng ? { latitude: String(lat), longitude: String(lng) } : {});
    const r = await borzo<{ order: { order_id: number; payment_amount?: string; points?: { tracking_url?: string }[] } }>(token, "/create-order", { matter: "Packed order", vehicle_type_id: 8, points: [{ address: o.oaddress, contact_person: { phone: o.ophone.slice(1), name: o.oname }, ...spot(o.lat, o.lng) }, { address: o.customer.address, contact_person: { phone: o.customer.phone.slice(1), name: o.customer.name }, client_order_id: o.number, ...spot(o.customer.lat, o.customer.lng) }] });
    ref = String(r.order.order_id); url = r.order.points?.at(-1)?.tracking_url ?? ""; costPaise = Math.round(Number(r.order.payment_amount ?? 0) * 100);
  }
  await as(who, async (tx) => {
    await moveIn(tx, id, orderId, "DISPATCHED", "staff", { by: who.name });
    await tx.query("insert into fulfillments (tenant_id, order_id, provider, status, details) values ($1,$2,'other','assigned',$3)", [id, orderId, JSON.stringify({ company: token ? "Borzo" : "Borzo (practice)", trackingUrl: /^https:\/\//.test(url) ? url : "", ref, costPaise })]);
  });
}
type BorzoEvent = { order?: { order_id?: number; status?: string; points?: { tracking_url?: string }[]; courier?: { latitude?: string; longitude?: string } } };
export async function borzoEvent(req: Request, tenantId: string): Promise<void> {
  const raw = await req.text(), k = await keys(tenantId), given = req.headers.get("x-dv-signature") ?? "";
  if (!k?.secret || !same(given, createHmac("sha256", unseal(k.secret, tenantId)).update(raw).digest("hex"))) throw forbidden();
  const o = (JSON.parse(raw) as BorzoEvent).order;
  if (!o?.order_id) return;
  const moved = await as(bot(tenantId), async (tx) => {
    const [f] = await tx.query<{ id: string; orderId: string; status: OrderStatus }>(`select f.id, f.order_id as "orderId", o.status from fulfillments f join orders o on o.id = f.order_id where f.tenant_id = $1 and f.details->>'ref' = $2 and f.status in ('assigned','started')`, [tenantId, String(o.order_id)]);
    if (!f) return null;
    const lat = Number(o.courier?.latitude), lng = Number(o.courier?.longitude);
    if (lat && lng) await tx.query("update fulfillments set lat = $3, lng = $4, located_at = now() where tenant_id = $1 and id = $2", [tenantId, f.id, lat, lng]);
    if (o.status === "active" && f.status === "DISPATCHED") { await moveIn(tx, tenantId, f.orderId, "OUT_FOR_DELIVERY", "rider"); return { orderId: f.orderId, cancelled: false }; }
    if (o.status === "completed") { if (f.status === "DISPATCHED") await moveIn(tx, tenantId, f.orderId, "OUT_FOR_DELIVERY", "rider"); await moveIn(tx, tenantId, f.orderId, "DELIVERED", "rider"); return { orderId: f.orderId, cancelled: false }; }
    // A cancelled courier does not cancel the order: the outlet sends it another way.
    if (o.status === "canceled") return { orderId: f.orderId, cancelled: true };
    return null;
  });
  if (moved) { await publish(tenantId, moved.orderId); if (moved.cancelled) await alertBusiness(tenantId, "alertCourier", "", `/app/orders/${moved.orderId}`); }
}
