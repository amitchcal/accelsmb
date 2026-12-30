import crypto from "node:crypto";
import type {
  PaymentAdapter,
  PaymentLinkRequest,
  PaymentLinkResponse,
} from "./adapter.ts";

export class RazorpayAdapter implements PaymentAdapter {
  readonly provider = "razorpay" as const;
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(config?: { keyId?: string; keySecret?: string; webhookSecret?: string }) {
    this.keyId = config?.keyId ?? process.env.RAZORPAY_KEY_ID ?? "";
    this.keySecret = config?.keySecret ?? process.env.RAZORPAY_KEY_SECRET ?? "";
    this.webhookSecret = config?.webhookSecret ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? "";
  }

  async createPaymentLink(req: PaymentLinkRequest): Promise<PaymentLinkResponse> {
    if (!this.keyId || !this.keySecret) {
      return {
        provider: "razorpay",
        paymentLinkId: `demo_plink_${req.orderNumber}`,
        checkoutUrl: `/demo-pay/${encodeURIComponent(req.orderId)}?amount=${req.amountInr}`,
        amountInr: req.amountInr,
        mode: "demo",
      };
    }

    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: Math.round(req.amountInr * 100), // paise
        currency: "INR",
        reference_id: req.orderNumber,
        description: req.description,
        customer: {
          name: req.customerName,
          contact: req.customerPhone,
        },
        notify: { sms: false, email: false }, // WA handles receipt (cheaper!)
        notes: { tenant_id: req.tenantId, order_id: req.orderId },
      }),
    });
    if (!res.ok) {
      throw new Error(`Razorpay payment link failed (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as { id: string; short_url: string };
    return {
      provider: "razorpay",
      paymentLinkId: data.id,
      checkoutUrl: data.short_url,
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
    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }
}

export function estimateRazorpayFeeInr(amountInr: number): {
  feeExGst: number;
  feeInclGst: number;
} {
  const feeExGst = Number((amountInr * 0.02).toFixed(2));
  const feeInclGst = Number((feeExGst * 1.18).toFixed(2));
  return { feeExGst, feeInclGst };
}
