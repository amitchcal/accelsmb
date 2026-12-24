import crypto from "node:crypto";
import type { Fulfillment } from "../../lib/types.ts";
import type { DispatchAdapter, DispatchAssignmentRequest } from "./adapter.ts";

export class InHouseRiderAdapter implements DispatchAdapter {
  readonly provider = "inhouse" as const;

  async createTask(req: DispatchAssignmentRequest): Promise<Fulfillment> {
    const token = crypto.randomBytes(12).toString("hex");
    const otpCode = String(crypto.randomInt(1000, 9999));

    return {
      id: `ful-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: req.order.tenantId,
      orderId: req.order.id,
      provider: "inhouse",
      riderToken: token,
      riderName: req.riderName || "Assigned In-House Rider",
      riderPhone: req.riderPhone || "+919000000000",
      status: "ASSIGNED",
      otpCode,
      lastLat: req.order.deliveryLat,
      lastLng: req.order.deliveryLng,
      assignedAt: new Date().toISOString(),
    };
  }
}
