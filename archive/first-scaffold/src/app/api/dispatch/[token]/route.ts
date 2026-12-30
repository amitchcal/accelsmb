import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/db/store";

const RiderUpdateSchema = z.object({
  status: z.enum(["PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED"]).optional(),
  otpCode: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  proofPhotoUrl: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const store = getStore();
  const fulfillment = store.fulfillments.find((f) => f.riderToken === token);
  if (!fulfillment) {
    return NextResponse.json({ error: "Invalid dispatch token" }, { status: 404 });
  }
  const order = store.orders.find((o) => o.id === fulfillment.orderId);
  const node = order ? store.nodes.find((n) => n.id === order.nodeId) : undefined;
  return NextResponse.json({ fulfillment, order, node });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const parsed = RiderUpdateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const store = getStore();
  const fulfillment = store.fulfillments.find((f) => f.riderToken === token);
  if (!fulfillment) {
    return NextResponse.json({ error: "Invalid dispatch token" }, { status: 404 });
  }

  if (parsed.data.lat !== undefined) fulfillment.lastLat = parsed.data.lat;
  if (parsed.data.lng !== undefined) fulfillment.lastLng = parsed.data.lng;
  if (parsed.data.proofPhotoUrl) fulfillment.proofPhotoUrl = parsed.data.proofPhotoUrl;

  if (parsed.data.status === "DELIVERED") {
    if (parsed.data.otpCode !== fulfillment.otpCode) {
      return NextResponse.json({ error: "Invalid delivery OTP" }, { status: 422 });
    }
    fulfillment.status = "DELIVERED";
    fulfillment.deliveredAt = new Date().toISOString();
    const order = store.orders.find((o) => o.id === fulfillment.orderId);
    if (order) {
      order.status = "DELIVERED";
      order.version += 1;
      order.updatedAt = fulfillment.deliveredAt;
    }
  } else if (parsed.data.status) {
    fulfillment.status = parsed.data.status;
  }

  return NextResponse.json({ fulfillment });
}
