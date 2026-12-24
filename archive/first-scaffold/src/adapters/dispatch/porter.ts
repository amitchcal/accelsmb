import crypto from "node:crypto";
import type { Fulfillment } from "../../lib/types.ts";
import type { DispatchAdapter, DispatchAssignmentRequest } from "./adapter.ts";

/**
 * Porter 2W Hyperlocal backup dispatch (starting fare ~₹48 base in India).
 */
export class PorterDispatchAdapter implements DispatchAdapter {
  readonly provider = "porter" as const;
  private readonly apiKey: string;

  constructor() {
    this.apiKey = process.env.PORTER_API_KEY ?? "";
  }

  async createTask(req: DispatchAssignmentRequest): Promise<Fulfillment> {
    const trackingId = `PRT-${Date.now().toString().slice(-6)}`;
    return {
      id: `ful-${crypto.randomUUID().slice(0, 8)}`,
      tenantId: req.order.tenantId,
      orderId: req.order.id,
      provider: "porter",
      externalTrackingId: this.apiKey ? trackingId : `DEMO-${trackingId}`,
      riderToken: crypto.randomBytes(10).toString("hex"),
      riderName: "Porter Partner Rider",
      riderPhone: "+918000000000",
      status: "ASSIGNED",
      otpCode: String(crypto.randomInt(1000, 9999)),
      assignedAt: new Date().toISOString(),
    };
  }
}
