import type { OrderSummary } from "./api.ts";
import type { MessageKey } from "./i18n.ts";
/**
 * One path for every order, whatever the business or the channel (FC-06).
 * PLACED waits for online payment. COD_CONFIRM waits for the customer to confirm a cash order.
 * ACKNOWLEDGED means the order is real: the outlet's alarm rings until somebody accepts it.
 */
export const ORDER_STATUSES = ["PLACED", "RX_VERIFICATION", "COD_CONFIRM", "ACKNOWLEDGED", "ACCEPTED", "PACKING", "READY_FOR_DISPATCH", "DISPATCHED", "OUT_FOR_DELIVERY", "DELIVERED", "REJECTED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Fulfilment = "delivery" | "pickup";
export type OrderActor = "system" | "staff" | "customer" | "rider";

type Rule = Partial<Record<OrderStatus, OrderActor[]>>;
const NEXT: Record<OrderStatus, Rule> = {
  PLACED: { RX_VERIFICATION: ["system"], COD_CONFIRM: ["system"], ACKNOWLEDGED: ["system"], CANCELLED: ["system", "customer", "staff"] },
  RX_VERIFICATION: { ACKNOWLEDGED: ["staff"], COD_CONFIRM: ["staff"], REJECTED: ["staff"], CANCELLED: ["system", "customer", "staff"] },
  COD_CONFIRM: { ACKNOWLEDGED: ["customer", "staff"], REJECTED: ["staff"], CANCELLED: ["system", "customer", "staff"] },
  ACKNOWLEDGED: { ACCEPTED: ["staff"], REJECTED: ["staff"], CANCELLED: ["customer", "staff"] },
  ACCEPTED: { PACKING: ["staff"], CANCELLED: ["staff"] },
  PACKING: { READY_FOR_DISPATCH: ["staff"], CANCELLED: ["staff"] },
  READY_FOR_DISPATCH: { DISPATCHED: ["staff"], DELIVERED: ["staff"], CANCELLED: ["staff"] },
  DISPATCHED: { OUT_FOR_DELIVERY: ["rider", "staff"], READY_FOR_DISPATCH: ["staff"], CANCELLED: ["staff"] },
  OUT_FOR_DELIVERY: { DELIVERED: ["rider", "staff"], CANCELLED: ["staff"] },
  DELIVERED: {}, REJECTED: {}, CANCELLED: {},
};
/** A pickup order is handed over at the counter; a delivery order must go through a rider. */
const fits = (to: OrderStatus, from: OrderStatus, f: Fulfilment) => (from !== "READY_FOR_DISPATCH" ? true : to === "DISPATCHED" ? f === "delivery" : to === "DELIVERED" ? f === "pickup" : true);

export const canMove = (from: OrderStatus, to: OrderStatus, actor: OrderActor, fulfilment: Fulfilment = "delivery"): boolean => (NEXT[from][to]?.includes(actor) ?? false) && fits(to, from, fulfilment);
export const nextStatuses = (from: OrderStatus, actor: OrderActor, fulfilment: Fulfilment): OrderStatus[] => (Object.keys(NEXT[from]) as OrderStatus[]).filter((to) => canMove(from, to, actor, fulfilment));
export const isFinished = (s: OrderStatus) => s === "DELIVERED" || s === "REJECTED" || s === "CANCELLED";
/** Not yet the outlet's business: nobody has paid or confirmed. */
export const isUnconfirmed = (s: OrderStatus) => s === "PLACED" || s === "COD_CONFIRM" || s === "RX_VERIFICATION";
/** The one step staff take most often from here. Refusing and cancelling need a reason, so they are never the main step. */
export const mainStep = (o: Pick<OrderSummary, "status" | "fulfilment">): OrderStatus | undefined => nextStatuses(o.status, "staff", o.fulfilment).find((s) => s !== "CANCELLED" && s !== "REJECTED" && !(o.status === "DISPATCHED" && s === "READY_FOR_DISPATCH"));
/** What staff read about the money for an order, or null while there is nothing to say. */
export const moneyKey = (o: Pick<OrderSummary, "refund" | "paymentMode" | "paymentStatus" | "status">): MessageKey | null => (o.refund ? `refund_${o.refund}` : o.paymentStatus === "paid" ? (o.paymentMode === "cod" ? "paidCash" : "paidOnline") : o.paymentMode === "cod" && !isFinished(o.status) ? "cashDue" : null);
