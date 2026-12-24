import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RazorpayAdapter } from "@/adapters/payments/razorpay";
import { sendWhatsAppMessage } from "@/adapters/channels/whatsapp";
import { resolveNearestServiceableNode } from "@/core/geofence";
import { createOrderNumber, generateId, getStore } from "@/lib/db/store";
import { assertAuthorized, resolveRequestClaims } from "@/lib/rbac";

const CreateOrderSchema = z.object({
  tenantId: z.string(),
  customerName: z.string().min(2),
  customerPhone: z.string().min(8),
  channel: z.enum(["pwa", "whatsapp", "voice", "pos"]).default("pwa"),
  sourceTag: z.string().optional(),
  paymentMode: z.enum(["prepaid", "cod"]),
  deliveryAddress: z.string().min(5),
  deliveryLat: z.number(),
  deliveryLng: z.number(),
  couponCode: z.string().optional(),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        catalogItemId: z.string(),
        qty: z.number().int().min(1).max(50),
      })
    )
    .min(1),
});

export async function GET(req: NextRequest) {
  const claims = resolveRequestClaims(req.headers);
  const tenantId = req.nextUrl.searchParams.get("tenantId") ?? claims?.tenantId;
  const auth = assertAuthorized(claims, "order:manage", tenantId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const store = getStore();
  const orders = store.orders
    .filter((o) => !tenantId || o.tenantId === tenantId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ orders });
}

export async function POST(req: NextRequest) {
  const parsed = CreateOrderSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const store = getStore();
  const tenant = store.tenants.find((t) => t.id === parsed.data.tenantId);
  if (!tenant) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  // Server-side geofence & delivery fee resolution (never trust client fee)
  const tenantNodes = store.nodes.filter((n) => n.tenantId === tenant.id);
  const geo = resolveNearestServiceableNode(
    tenantNodes,
    parsed.data.deliveryLat,
    parsed.data.deliveryLng
  );
  if (!geo.serviceable || !geo.node) {
    return NextResponse.json(
      { error: geo.reason ?? "Outside delivery zone", distanceKm: geo.distanceKm },
      { status: 422 }
    );
  }

  // Server-side item price & inventory check
  const lineItems = [];
  let subtotalInr = 0;
  for (const requested of parsed.data.items) {
    const item = store.catalog.find(
      (c) => c.id === requested.catalogItemId && c.tenantId === tenant.id && c.isActive
    );
    if (!item) {
      return NextResponse.json(
        { error: `Invalid catalog item: ${requested.catalogItemId}` },
        { status: 400 }
      );
    }
    const inv = store.inventory.find(
      (i) => i.nodeId === geo.node!.id && i.catalogItemId === item.id
    );
    if (inv && !inv.inStock) {
      return NextResponse.json(
        { error: `${item.name} is currently out of stock at ${geo.node.name}` },
        { status: 409 }
      );
    }
    const unitPriceInr = inv?.overridePriceInr ?? item.priceInr;
    const lineTotalInr = unitPriceInr * requested.qty;
    subtotalInr += lineTotalInr;
    lineItems.push({
      catalogItemId: item.id,
      name: item.name,
      qty: requested.qty,
      unitPriceInr,
      lineTotalInr,
    });
  }

  const discountInr =
    parsed.data.couponCode?.toUpperCase() === "DIRECT50" && subtotalInr >= 300 ? 50 : 0;
  const totalInr = Math.max(0, subtotalInr + geo.deliveryFeeInr - discountInr);

  const now = new Date().toISOString();
  const orderId = generateId("ord");
  const orderNumber = createOrderNumber();

  const order = {
    id: orderId,
    orderNumber,
    tenantId: tenant.id,
    nodeId: geo.node.id,
    customerName: parsed.data.customerName,
    customerPhone: parsed.data.customerPhone,
    channel: parsed.data.channel,
    sourceTag: parsed.data.sourceTag,
    status: "PLACED" as const,
    paymentMode: parsed.data.paymentMode,
    paymentStatus:
      parsed.data.paymentMode === "cod"
        ? ("COD_AWAITING_CONFIRM" as const)
        : ("PENDING" as const),
    codConfirmed: false,
    items: lineItems,
    subtotalInr,
    deliveryFeeInr: geo.deliveryFeeInr,
    discountInr,
    totalInr,
    couponCode: discountInr > 0 ? parsed.data.couponCode?.toUpperCase() : undefined,
    deliveryAddress: parsed.data.deliveryAddress,
    deliveryLat: parsed.data.deliveryLat,
    deliveryLng: parsed.data.deliveryLng,
    etaMinutes: 35,
    version: 1,
    notes: parsed.data.notes,
    createdAt: now,
    updatedAt: now,
  };

  store.orders.unshift(order);
  store.orderEvents.push({
    id: generateId("evt"),
    tenantId: tenant.id,
    orderId: order.id,
    eventType: "order.placed",
    fromStatus: null,
    toStatus: "PLACED",
    actorId: parsed.data.customerPhone,
    payload: { orderNumber, nodeId: geo.node.id, totalInr, paymentMode: order.paymentMode },
    publishedToBus: false,
    createdAt: now,
  });

  let paymentLink = null;
  if (order.paymentMode === "prepaid") {
    const rzp = new RazorpayAdapter();
    paymentLink = await rzp.createPaymentLink({
      tenantId: tenant.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amountInr: totalInr,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      description: `Order ${orderNumber} — ${tenant.name}`,
    });
  } else if (tenant.featureFlags.cod_wa_confirm_required) {
    await sendWhatsAppMessage({
      phoneNumberId: tenant.whatsappPhoneNumberId,
      to: order.customerPhone,
      body: `Please confirm your COD order ${orderNumber} (₹${totalInr}) from ${tenant.name}.`,
      buttons: [
        { id: `confirm_cod:${order.id}`, title: "Confirm Order" },
        { id: `cancel_cod:${order.id}`, title: "Cancel" },
      ],
    });
  }

  return NextResponse.json(
    { order, assignedNode: geo.node, distanceKm: geo.distanceKm, paymentLink },
    { status: 201 }
  );
}
