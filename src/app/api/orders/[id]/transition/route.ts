import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InHouseRiderAdapter } from "@/adapters/dispatch/inhouse";
import { PorterDispatchAdapter } from "@/adapters/dispatch/porter";
import { OrderTransitionError, transitionOrder } from "@/core/order-machine";
import { getStore } from "@/lib/db/store";
import { assertAuthorized, resolveRequestClaims } from "@/lib/rbac";

const TransitionSchema = z.object({
  toStatus: z.enum([
    "ACKNOWLEDGED",
    "ACCEPTED",
    "PACKING",
    "READY",
    "OUT",
    "DELIVERED",
    "CANCELLED",
    "REJECTED",
  ]),
  expectedVersion: z.number().int().min(1),
  etaMinutes: z.number().int().min(5).max(180).optional(),
  reason: z.string().optional(),
  dispatchProvider: z.enum(["inhouse", "porter"]).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = getStore();
  const idx = store.orders.findIndex((o) => o.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const existing = store.orders[idx];
  const claims = resolveRequestClaims(req.headers);
  const auth = assertAuthorized(claims, "order:manage", existing.tenantId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const parsed = TransitionSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const tenant = store.tenants.find((t) => t.id === existing.tenantId);

  try {
    const { order, event } = transitionOrder({
      order: existing,
      toStatus: parsed.data.toStatus,
      expectedVersion: parsed.data.expectedVersion,
      actorId: claims!.uid,
      etaMinutes: parsed.data.etaMinutes,
      reason: parsed.data.reason,
      requireCodConfirmBeforeAccept: tenant?.featureFlags.cod_wa_confirm_required ?? true,
    });

    store.orders[idx] = order;
    store.orderEvents.push(event);

    let fulfillment = store.fulfillments.find((f) => f.orderId === order.id);
    if (order.status === "OUT" && !fulfillment) {
      const adapter =
        parsed.data.dispatchProvider === "porter"
          ? new PorterDispatchAdapter()
          : new InHouseRiderAdapter();
      fulfillment = await adapter.createTask({ order });
      store.fulfillments.push(fulfillment);
    }

    return NextResponse.json({ order, event, fulfillment });
  } catch (err) {
    if (err instanceof OrderTransitionError) {
      const status = err.code === "VERSION_CONFLICT" ? 409 : 422;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    throw err;
  }
}
