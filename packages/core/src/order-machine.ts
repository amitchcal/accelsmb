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
  RX_VERIFICATION: { ACKNOWLEDGED: ["staff"], REJECTED: ["staff"], CANCELLED: ["system", "customer", "staff"] },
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
