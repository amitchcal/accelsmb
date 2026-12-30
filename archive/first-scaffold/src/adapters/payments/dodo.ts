import crypto from "node:crypto";
import type {
  PaymentAdapter,
  PaymentLinkRequest,
  PaymentLinkResponse,
} from "./adapter.ts";

/**
 * Global Merchant-of-Record adapter (Dodo Payments primary; Paddle/Creem backup).
 * Used for international SaaS retainers without a US entity.
 */
export class DodoPaymentsAdapter implements PaymentAdapter {
  readonly provider = "dodo" as const;
  private readonly apiKey: string;
  private readonly webhookSecret: string;

  constructor() {
    this.apiKey = process.env.DODO_API_KEY ?? "";
    this.webhookSecret = process.env.DODO_WEBHOOK_SECRET ?? "";
  }

  async createPaymentLink(req: PaymentLinkRequest): Promise<PaymentLinkResponse> {
    if (!this.apiKey) {
      return {
        provider: "dodo",
        paymentLinkId: `demo_dodo_${req.orderNumber}`,
        checkoutUrl: `/demo-pay/${encodeURIComponent(req.orderId)}?provider=dodo&amount=${req.amountInr}`,
        amountInr: req.amountInr,
        mode: "demo",
      };
    }

    return {
      provider: "dodo",
      paymentLinkId: `dodo_${req.orderNumber}`,
      checkoutUrl: `https://checkout.dodopayments.com/pay/${encodeURIComponent(req.orderId)}`,
      amountInr: req.amountInr,
      mode: "live",
    };
  }

  verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
    if (!signature || !this.webhookSecret) return false;
    const expected = crypto
      .createHmac("sha256", this.webhookSecret)
      .update(rawBody, "utf8")
      .digest("hex");
    const a = Buffer.from(signature, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
}
