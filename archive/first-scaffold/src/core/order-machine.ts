import crypto from "node:crypto";
import type { Order, OrderEvent, OrderStatus } from "../lib/types.ts";

/**
 * Universal Order State Machine (FC-06) with transactional outbox event emission.
 * Lifecycle: PLACED -> ACKNOWLEDGED -> ACCEPTED -> PACKING -> READY -> OUT -> DELIVERED
 * Plus controlled CANCELLED / REJECTED exits.
 */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ["ACKNOWLEDGED", "ACCEPTED", "REJECTED", "CANCELLED"],
  ACKNOWLEDGED: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["PACKING", "CANCELLED"],
  PACKING: ["READY", "CANCELLED"],
  READY: ["OUT", "DELIVERED", "CANCELLED"],
  OUT: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
  REJECTED: [],
};

export interface TransitionOrderInput {
  order: Order;
  toStatus: OrderStatus;
  expectedVersion: number;
  actorId: string;
  etaMinutes?: number;
  reason?: string;
  requireCodConfirmBeforeAccept?: boolean;
}

export interface TransitionOrderResult {
  order: Order;
  event: OrderEvent;
}

export class OrderTransitionError extends Error {
  readonly code: "VERSION_CONFLICT" | "INVALID_TRANSITION" | "COD_NOT_CONFIRMED" | "PREPAID_UNPAID";
  constructor(code: OrderTransitionError["code"], message: string) {
    super(message);
    this.name = "OrderTransitionError";
    this.code = code;
  }
}

export function transitionOrder(input: TransitionOrderInput): TransitionOrderResult {
  const { order, toStatus, expectedVersion, actorId } = input;

  if (order.version !== expectedVersion) {
    throw new OrderTransitionError(
      "VERSION_CONFLICT",
      `Concurrent update detected on ${order.orderNumber}: expected v${expectedVersion}, found v${order.version}.`
    );
  }

  const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
  if (!allowed.includes(toStatus)) {
    throw new OrderTransitionError(
      "INVALID_TRANSITION",
      `Cannot transition ${order.orderNumber} from ${order.status} to ${toStatus}.`
    );
  }

  // Guardrail (FC-05): block cooking until COD is confirmed via WA tap-to-confirm or prepaid is PAID.
  if (toStatus === "ACCEPTED") {
    if (order.paymentMode === "prepaid" && order.paymentStatus !== "PAID") {
      throw new OrderTransitionError(
        "PREPAID_UNPAID",
        `Prepaid order ${order.orderNumber} cannot be accepted before payment is PAID (current: ${order.paymentStatus}).`
      );
    }
    if (
      order.paymentMode === "cod" &&
      input.requireCodConfirmBeforeAccept !== false &&
      !order.codConfirmed
    ) {
      throw new OrderTransitionError(
        "COD_NOT_CONFIRMED",
        `COD order ${order.orderNumber} requires WhatsApp tap-to-confirm before cooking.`
      );
    }
  }

  const now = new Date().toISOString();
  const updatedOrder: Order = {
    ...order,
    status: toStatus,
    etaMinutes: input.etaMinutes ?? order.etaMinutes,
    version: order.version + 1,
    updatedAt: now,
  };

  const event: OrderEvent = {
    id: `evt-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: order.tenantId,
    orderId: order.id,
    eventType: `order.${toStatus.toLowerCase()}`,
    fromStatus: order.status,
    toStatus,
    actorId,
    payload: {
      orderNumber: order.orderNumber,
      nodeId: order.nodeId,
      channel: order.channel,
      etaMinutes: updatedOrder.etaMinutes,
      totalInr: order.totalInr,
      reason: input.reason,
    },
    publishedToBus: false,
    createdAt: now,
  };

  return { order: updatedOrder, event };
}
