import { NextRequest, NextResponse } from "next/server";
import { RazorpayAdapter } from "@/adapters/payments/razorpay";
import { generateId, getStore, markIdempotencyKey } from "@/lib/db/store";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const rzp = new RazorpayAdapter();

  if (process.env.RAZORPAY_WEBHOOK_SECRET) {
    const valid = rzp.verifyWebhookSignature(
      rawBody,
      req.headers.get("x-razorpay-signature")
    );
    if (!valid) {
      return NextResponse.json({ error: "Invalid Razorpay signature" }, { status: 401 });
    }
  }

  const eventId = req.headers.get("x-razorpay-event-id") ?? `rzp-${Date.now()}`;
  if (!markIdempotencyKey(`razorpay:${eventId}`)) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const payload = JSON.parse(rawBody) as {
    event?: string;
    payload?: {
      payment_link?: { entity?: { notes?: { order_id?: string; tenant_id?: string }; amount_paid?: number } };
    };
  };

  const orderId = payload.payload?.payment_link?.entity?.notes?.order_id;
  if (payload.event === "payment_link.paid" && orderId) {
    const store = getStore();
    const order = store.orders.find((o) => o.id === orderId);
    if (order) {
      order.paymentStatus = "PAID";
      order.updatedAt = new Date().toISOString();
      store.orderEvents.push({
        id: generateId("evt"),
        tenantId: order.tenantId,
        orderId: order.id,
        eventType: "payment.paid",
        fromStatus: order.status,
        toStatus: order.status,
        actorId: "razorpay-webhook",
        payload: { eventId, amountPaise: payload.payload?.payment_link?.entity?.amount_paid },
        publishedToBus: false,
        createdAt: order.updatedAt,
      });
    }
  }

  return NextResponse.json({ ok: true, event: payload.event });
}
