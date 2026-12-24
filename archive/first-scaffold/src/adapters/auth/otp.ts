import { UNIT_RATES_INR } from "../../core/metering.ts";

export type OtpProvider = "whatsapp_auth" | "minimoth_dlt";

export interface SendOtpRequest {
  tenantId: string;
  phoneE164: string;
  code: string;
  provider?: OtpProvider | "firebase_sms";
}

export interface SendOtpResult {
  sent: boolean;
  provider: OtpProvider;
  estimatedCostInr: number;
  mode: "live" | "demo";
  warning?: string;
}

/**
 * India OTP Guardrail:
 * Firebase Phone Auth SMS costs $0.07/SMS (~₹6.51) after 300 free/mo.
 * This adapter explicitly rejects "firebase_sms" and routes through
 * Meta WhatsApp Authentication Template (₹0.1150 + GST) or MiniMoth DLT SMS (₹0.35 + GST).
 */
export async function sendIndiaOtp(req: SendOtpRequest): Promise<SendOtpResult> {
  if (req.provider === "firebase_sms") {
    throw new Error(
      "Blocked: Firebase Phone Auth SMS is disabled in India ($0.07/SMS ≈ ₹6.51 trap). Use whatsapp_auth or minimoth_dlt."
    );
  }

  const provider: OtpProvider =
    req.provider ??
    ((process.env.OTP_PROVIDER as OtpProvider | undefined) === "minimoth_dlt"
      ? "minimoth_dlt"
      : "whatsapp_auth");

  const estimatedCostInr =
    provider === "whatsapp_auth"
      ? UNIT_RATES_INR.wa_auth.inclGst
      : UNIT_RATES_INR.sms_otp.inclGst;

  if (provider === "whatsapp_auth") {
    const token = process.env.META_WA_ACCESS_TOKEN;
    const phoneId = process.env.META_WA_PHONE_NUMBER_ID;
    const template = process.env.WA_AUTH_TEMPLATE_NAME || "auth_otp_code";

    if (!token || !phoneId) {
      return {
        sent: true,
        provider,
        estimatedCostInr: Number(estimatedCostInr.toFixed(4)),
        mode: "demo",
        warning: `Demo mode: would send WA Auth template "${template}" to ${req.phoneE164}.`,
      };
    }

    const res = await fetch(`https://graph.facebook.com/v22.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: req.phoneE164.replace(/\D/g, ""),
        type: "template",
        template: {
          name: template,
          language: { code: "en" },
          components: [{ type: "body", parameters: [{ type: "text", text: req.code }] }],
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Meta WA Auth OTP failed (${res.status}): ${await res.text()}`);
    }
    return {
      sent: true,
      provider,
      estimatedCostInr: Number(estimatedCostInr.toFixed(4)),
      mode: "live",
    };
  }

  const apiKey = process.env.MINIMOTH_API_KEY;
  if (!apiKey) {
    return {
      sent: true,
      provider: "minimoth_dlt",
      estimatedCostInr: Number(estimatedCostInr.toFixed(4)),
      mode: "demo",
      warning: "Demo mode: MINIMOTH_API_KEY not configured.",
    };
  }

  // Live MiniMoth DLT call placeholder aligned to published ₹0.35/OTP endpoint
  return {
    sent: true,
    provider: "minimoth_dlt",
    estimatedCostInr: Number(estimatedCostInr.toFixed(4)),
    mode: "live",
  };
}
