import crypto from "node:crypto";
import { FX_USD_INR, GST_RATE } from "../../core/metering.ts";

export interface BolnaCallWebhookPayload {
  call_id: string;
  agent_id: string;
  status: "completed" | "no-answer" | "busy" | "failed" | "in-progress";
  from_number: string;
  to_number?: string;
  duration_seconds?: number;
  transcript?: string;
  summary?: string;
  recording_url?: string;
  extracted_data?: {
    intent?: "order" | "enquiry" | "wismo" | "complaint" | "catering" | "booking";
    order_number?: string;
    customer_name?: string;
  };
}

export const BOLNA_VALUE_RATE_USD_PER_MIN = 0.04;
export const BOLNA_STANDARD_RATE_USD_PER_MIN = 0.06;

/**
 * Computes Bolna billed cost using 30-second pulse billing.
 * Busy / no-answer / failed calls are billed ₹0 on Bolna Value tier.
 */
export function estimateBolnaCallCostInr(
  durationSeconds: number,
  status: BolnaCallWebhookPayload["status"],
  tier: "value" | "standard" = "value"
): { billedMinutes: number; exGstInr: number; inclGstInr: number } {
  if (status === "no-answer" || status === "busy" || status === "failed" || durationSeconds <= 0) {
    return { billedMinutes: 0, exGstInr: 0, inclGstInr: 0 };
  }
  const pulses = Math.ceil(durationSeconds / 30);
  const billedMinutes = pulses * 0.5;
  const rateUsd = tier === "value" ? BOLNA_VALUE_RATE_USD_PER_MIN : BOLNA_STANDARD_RATE_USD_PER_MIN;
  const exGstInr = Number((billedMinutes * rateUsd * FX_USD_INR).toFixed(2));
  const inclGstInr = Number((exGstInr * (1 + GST_RATE)).toFixed(2));
  return { billedMinutes, exGstInr, inclGstInr };
}

export function verifyBolnaWebhookSecret(
  providedSecret: string | null,
  expectedSecret: string
): boolean {
  if (!providedSecret || !expectedSecret) return false;
  const a = Buffer.from(providedSecret, "utf8");
  const b = Buffer.from(expectedSecret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * TRAI/DND outbound calling window guard: 9:00 AM – 9:00 PM IST.
 */
export function isWithinTraiCallingWindow(date = new Date()): boolean {
  const istHour = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(date)
  );
  return istHour >= 9 && istHour < 21;
}

export function shouldTriggerMissedCallRecovery(
  payload: BolnaCallWebhookPayload
): boolean {
  return (
    payload.status === "no-answer" ||
    payload.status === "busy" ||
    (payload.status === "completed" && (payload.duration_seconds ?? 0) < 12)
  );
}
