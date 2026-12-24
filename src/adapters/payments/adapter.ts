export interface PaymentLinkRequest {
  tenantId: string;
  orderId: string;
  orderNumber: string;
  amountInr: number;
  customerName: string;
  customerPhone: string;
  description: string;
}

export interface PaymentLinkResponse {
  provider: "razorpay" | "dodo" | "paddle" | "creem";
  paymentLinkId: string;
  checkoutUrl: string;
  amountInr: number;
  mode: "live" | "demo";
}

export interface PaymentAdapter {
  readonly provider: PaymentLinkResponse["provider"];
  createPaymentLink(req: PaymentLinkRequest): Promise<PaymentLinkResponse>;
  verifyWebhookSignature(rawBody: string, signature: string | null): boolean;
}
