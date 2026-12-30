import { createHmac, randomBytes } from "node:crypto";
import type { PayWith, Principal, paymentKeysSchema } from "@accelsmb/core";
import type { z } from "zod";
import { alertBusiness } from "./alerts";
import { getDb } from "./db";
import { HttpError, forbidden } from "./errors";
import { isLocal } from "./llm";
import { moveIn, publish } from "./order-moves";
import { seal, unseal } from "./secrets";
import { bot } from "./usage";
import { same } from "./whatsapp";

const API = "https://api.razorpay.com/v1";
interface Keys { id: string; secret: string; webhook: string }

export async function paymentKeys(tenantId: string): Promise<Keys | null> {
  const [k] = await (await getDb()).system((tx) => tx.query<{ id: string | null; secret: string | null; webhook: string | null }>("select razorpay_key_id as id, razorpay_key_secret as secret, razorpay_webhook_secret as webhook from tenant_secrets where tenant_id = $1", [tenantId]));
  return k?.id && k.secret && k.webhook ? { id: k.id, secret: unseal(k.secret, tenantId), webhook: unseal(k.webhook, tenantId) } : null;
}
export async function savePaymentKeys(who: Principal, tenantId: string, v: z.output<typeof paymentKeysSchema>) {
  // The app role cannot touch this table, so the permission is checked again here.
  if (who.role !== "agency_admin") throw forbidden();
  await (await getDb()).system(async (tx) => {
    await tx.query(`insert into tenant_secrets (tenant_id, razorpay_key_id, razorpay_key_secret, razorpay_webhook_secret) values ($1,$2,$3,$4)
      on conflict (tenant_id) do update set razorpay_key_id = excluded.razorpay_key_id, razorpay_key_secret = excluded.razorpay_key_secret, razorpay_webhook_secret = excluded.razorpay_webhook_secret, updated_at = now()`,
      [tenantId, v.keyId, seal(v.keySecret, tenantId), seal(v.webhookSecret, tenantId)]);
    await tx.query("insert into audit_log (tenant_id, actor_id, action, detail) values ($1,$2,'payments.keys_changed',$3)", [tenantId, who.userId, JSON.stringify({ keyId: v.keyId })]);
  });
}
/** Which key is in use, for the agency's screen. Never the secret part. */
export const paymentKeyId = async (tenantId: string) => (await (await getDb()).system((tx) => tx.query<{ id: string | null }>("select razorpay_key_id as id from tenant_secrets where tenant_id = $1", [tenantId])))[0]?.id ?? null;
export const canPayOnline = async (tenantId: string) => isLocal() || (await paymentKeyId(tenantId)) !== null;

/** `refused` means asking again will not help. */
class RazorpayError extends Error {
  readonly refused: boolean;
  constructor(refused: boolean, message: string) { super(message); this.refused = refused; }
}
async function razorpay<T>(k: Keys, method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { method, headers: { authorization: `Basic ${Buffer.from(`${k.id}:${k.secret}`).toString("base64")}`, "content-type": "application/json", ...headers }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(12_000) });
  } catch { throw new RazorpayError(false, "Razorpay did not answer"); }
  const r = (await res.json().catch(() => null)) as { error?: { description?: string } } | null;
  // 409 means the same refund is already in progress, so it is worth asking again later.
  if (!res.ok) throw new RazorpayError(res.status >= 400 && res.status < 500 && ![401, 409, 429].includes(res.status), (r?.error?.description ?? `Razorpay answered ${res.status}`).slice(0, 200));
  return r as T;
}

type For = { orderId: string } | { billId: string };
/** Opens a payment for an order or an invoice, or returns the one already open: Razorpay allows many tries on one order. */
export async function startPayment(tenantId: string, what: For, number: number, amountPaise: number): Promise<PayWith> {
  const [column, ownId, label] = "orderId" in what ? ["order_id", what.orderId, "order"] as const : ["bill_id", what.billId, "invoice"] as const;
  const db = await getDb(), keys = await paymentKeys(tenantId), provider = keys ? "razorpay" : "practice";
  if (!keys && !isLocal()) throw new HttpError(409, "no_online_payment", "Online payment is not set up");
  const [open] = await db.as(bot(tenantId), (tx) => tx.query<{ ref: string }>("select provider_order_id as ref from payments where tenant_id = $1 and " + column + " = $2 and provider = $3 and status = 'created' and amount_paise = $4 limit 1", [tenantId, ownId, provider, amountPaise]));
  let ref = open?.ref;
  if (!ref) {
    try { ref = keys ? (await razorpay<{ id: string }>(keys, "POST", "/orders", { amount: amountPaise, currency: "INR", receipt: ownId, notes: { [label]: String(number) } })).id : `practice_${randomBytes(9).toString("base64url")}`; }
    catch (e) { console.error("Payment could not start", (e as Error).message); throw new HttpError(502, "payment_unavailable", "Online payment is not available just now. Try again in a minute."); }
    await db.as(bot(tenantId), (tx) => tx.query(`insert into payments (tenant_id, ${column}, provider, provider_order_id, amount_paise) values ($1,$2,$3,$4,$5)`, [tenantId, ownId, provider, ref, amountPaise]));
  }
  return keys ? { provider: "razorpay", keyId: keys.id, orderId: ref, amountPaise } : { provider: "practice", amountPaise };
}

/** Records money that has truly arrived. Safe to call many times: webhook, browser and the timed check may all report the same payment. */
export async function settle(tenantId: string, ref: string, paymentId: string, amountPaise: number): Promise<void> {
  const [found] = await (await getDb()).as(bot(tenantId), (tx) => tx.query<{ orderId: string | null; billId: string | null }>(`select order_id as "orderId", bill_id as "billId" from payments where tenant_id = $1 and provider_order_id = $2`, [tenantId, ref]));
  if (found?.billId) return settleBill(tenantId, found.billId, ref, paymentId, amountPaise);
  if (!found?.orderId) return;
  const id = found.orderId, orderId = await (await getDb()).as(bot(tenantId), async (tx) => {
    // Always the order first, then the payment, so two workers can never wait for each other.
    const [o] = await tx.query<{ status: string; rx: boolean }>("select status, needs_rx as rx from orders where tenant_id = $1 and id = $2 for update", [tenantId, id]);
    const [p] = await tx.query<{ id: string; status: string; amount: string }>("select id, status, amount_paise as amount from payments where tenant_id = $1 and provider_order_id = $2 for update", [tenantId, ref]);
    if (p!.status !== "created") return null;
    if (Number(p!.amount) !== amountPaise) { console.error("Payment amount does not match", ref); return null; }
    const wanted = o!.status === "PLACED";
    await tx.query("update payments set status = $3, provider_payment_id = $4, updated_at = now() where tenant_id = $1 and id = $2", [tenantId, p!.id, wanted ? "paid" : "refund_due", paymentId]);
    await tx.query("update orders set payment_status = 'paid' where tenant_id = $1 and id = $2", [tenantId, id]);
    // Money that arrives after the order was cancelled goes straight back. A prescription is checked before the outlet starts.
    if (wanted) await moveIn(tx, tenantId, id, o!.rx ? "RX_VERIFICATION" : "ACKNOWLEDGED", "system");
    return id;
  });
  if (orderId) { await publish(tenantId, orderId); await refundDue(tenantId); }
}
/** The same for an invoice. Money for one that was cancelled, or paid in another way meanwhile, goes back. */
async function settleBill(tenantId: string, billId: string, ref: string, paymentId: string, amountPaise: number): Promise<void> {
  const { paidIn, finish } = await import("./bills");
  const sends = await (await getDb()).as(bot(tenantId), async (tx) => {
    await tx.query("select 1 from bills where tenant_id = $1 and id = $2 for update", [tenantId, billId]);
    const [p] = await tx.query<{ id: string; status: string; amount: string }>("select id, status, amount_paise as amount from payments where tenant_id = $1 and provider_order_id = $2 for update", [tenantId, ref]);
    if (p!.status !== "created") return null;
    if (Number(p!.amount) !== amountPaise) { console.error("Payment amount does not match", ref); return null; }
    const done = await paidIn(tx, tenantId, billId, "online");
    await tx.query("update payments set status = $3, provider_payment_id = $4, updated_at = now() where tenant_id = $1 and id = $2", [tenantId, p!.id, done === false ? "refund_due" : "paid", paymentId]);
    return done || [];
  });
  if (!sends) return;
  await finish(tenantId, sends);
  await refundDue(tenantId);
}

type Payment = { id: string; status: string; amount: number; order_id?: string };
/** The browser says it paid. Its proof is checked, and then Razorpay itself is asked whether the money was collected. */
export async function browserPaid(tenantId: string, ref: string, paymentId: string, signature: string): Promise<void> {
  const keys = await paymentKeys(tenantId);
  if (!keys || !same(signature, createHmac("sha256", keys.secret).update(`${ref}|${paymentId}`).digest("hex"))) throw forbidden();
  try {
    const p = await razorpay<Payment>(keys, "GET", `/payments/${paymentId}`);
    if (p.status === "captured" && p.order_id === ref) await settle(tenantId, ref, p.id, p.amount);
  } catch (e) { console.error("Payment check failed; the webhook or the timed check will settle it", (e as Error).message); }
}
/** Catches payments whose webhook never arrived. */
export async function checkPayment(tenantId: string, ref: string): Promise<void> {
  const keys = await paymentKeys(tenantId);
  if (!keys || !/^order_[A-Za-z0-9]+$/.test(ref)) return;
  const got = (await razorpay<{ items?: Payment[] }>(keys, "GET", `/orders/${ref}/payments`)).items?.find((p) => p.status === "captured");
  if (got) await settle(tenantId, ref, got.id, got.amount);
}

type Event = { event?: string; payload?: { payment?: { entity?: Payment }; refund?: { entity?: { id: string; status: string; payment_id: string } } } };
export async function razorpayEvent(req: Request, tenantId: string): Promise<void> {
  const raw = await req.text(), keys = await paymentKeys(tenantId), given = req.headers.get("x-razorpay-signature") ?? "";
  if (!keys || !same(given, createHmac("sha256", keys.webhook).update(raw).digest("hex"))) throw forbidden();
  const e = JSON.parse(raw) as Event, p = e.payload?.payment?.entity, r = e.payload?.refund?.entity;
  if ((e.event === "payment.captured" || e.event === "order.paid") && p?.order_id && p.status === "captured") await settle(tenantId, p.order_id, p.id, p.amount);
  if ((e.event === "refund.processed" || e.event === "refund.failed") && r) await refundResult(tenantId, r.payment_id, r.id, e.event === "refund.processed");
  // Recorded after the work succeeds: if it failed, Razorpay sends the event again and it is done then.
  await (await getDb()).system((tx) => tx.query("insert into processed_webhooks (provider, event_id, tenant_id) values ('razorpay',$1,$2) on conflict do nothing", [req.headers.get("x-razorpay-event-id")?.slice(0, 120) || randomBytes(12).toString("hex"), tenantId]));
}

async function refundResult(tenantId: string, paymentId: string, refundId: string, ok: boolean) {
  const done = await (await getDb()).as(bot(tenantId), async (tx) => {
    const [p] = await tx.query<{ orderId: string | null }>(`update payments set status = $3, refund_id = $4, error = $5, updated_at = now() where tenant_id = $1 and provider_payment_id = $2 and status in ('refund_due','refunding') returning order_id as "orderId"`, [tenantId, paymentId, ok ? "refunded" : "refund_failed", refundId, ok ? null : "Razorpay could not return the money"]);
    if (p?.orderId && ok) await tx.query("update orders set payment_status = 'refunded' where tenant_id = $1 and id = $2", [tenantId, p.orderId]);
    return p;
  });
  if (done && !ok) await alertBusiness(tenantId, "alertRefund", "", done.orderId ? `/app/orders/${done.orderId}` : "/app/bills");
}
/** Returns money that is owed. Each refund carries its own key, so asking twice can never pay twice. */
export async function refundDue(tenantId: string): Promise<number> {
  const db = await getDb(), who = bot(tenantId);
  const due = await db.as(who, (tx) => tx.query<{ id: string; provider: string; paymentId: string; amount: string }>(
    `update payments set status = 'refunding', updated_at = now() where tenant_id = $1 and (status = 'refund_due' or (status = 'refunding' and refund_id is null and updated_at < now() - interval '10 minutes'))
     returning id, provider, provider_payment_id as "paymentId", amount_paise as amount`, [tenantId]));
  const keys = due.some((d) => d.provider === "razorpay") ? await paymentKeys(tenantId) : null;
  for (const d of due) {
    if (d.provider === "practice") { await refundResult(tenantId, d.paymentId, `practice_refund_${d.id}`, true); continue; }
    try {
      if (!keys) throw new RazorpayError(true, "The payment keys were removed");
      const r = await razorpay<{ id: string; status: string }>(keys, "POST", `/payments/${d.paymentId}/refund`, { amount: Number(d.amount) }, { "X-Refund-Idempotency": d.id });
      if (r.status === "processed" || r.status === "failed") await refundResult(tenantId, d.paymentId, r.id, r.status === "processed");
      else await db.as(who, (tx) => tx.query("update payments set refund_id = $3, updated_at = now() where tenant_id = $1 and id = $2 and status = 'refunding'", [tenantId, d.id, r.id]));
    } catch (e) {
      const refused = e instanceof RazorpayError && e.refused;
      await db.as(who, (tx) => tx.query("update payments set status = $3, error = $4, updated_at = now() where tenant_id = $1 and id = $2 and status = 'refunding'", [tenantId, d.id, refused ? "refund_failed" : "refund_due", (e as Error).message]));
      if (refused) await alertBusiness(tenantId, "alertRefund", (e as Error).message, "/app/orders");
    }
  }
  return due.length;
}
