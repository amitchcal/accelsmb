import type { UsageLedgerEntry } from "../lib/types.ts";

/**
 * Published India Unit Rate Card (as of Dec 24, 2026) from 05_Client_Running_Costs.
 * USD/INR spot baseline = ₹92.9330 | India GST = 18%.
 */
export const FX_USD_INR = 92.933;
export const GST_RATE = 0.18;

export const UNIT_RATES_INR: Record<UsageLedgerEntry["metricType"], { exGst: number; inclGst: number }> = {
  wa_mktg: { exGst: 0.8631, inclGst: 0.8631 * (1 + GST_RATE) },
  wa_utility: { exGst: 0.115, inclGst: 0.115 * (1 + GST_RATE) },
  wa_auth: { exGst: 0.115, inclGst: 0.115 * (1 + GST_RATE) },
  wa_service: { exGst: 0.115, inclGst: 0.115 * (1 + GST_RATE) },
  llm_in_tok: {
    // gemini-3.5-flash-lite: $0.30 / 1M input tokens
    exGst: (0.3 / 1_000_000) * FX_USD_INR,
    inclGst: (0.3 / 1_000_000) * FX_USD_INR,
  },
  llm_out_tok: {
    // gemini-3.5-flash-lite: $2.50 / 1M output tokens
    exGst: (2.5 / 1_000_000) * FX_USD_INR,
    inclGst: (2.5 / 1_000_000) * FX_USD_INR,
  },
  bolna_min: {
    // Bolna Value tier: $0.04/min all-in India (Plivo/Vobiz)
    exGst: 0.04 * FX_USD_INR,
    inclGst: 0.04 * FX_USD_INR * (1 + GST_RATE),
  },
  sms_otp: {
    // MiniMoth DLT SMS fallback (avoid Firebase SMS $0.07/OTP ≈ ₹6.51 trap!)
    exGst: 0.35,
    inclGst: 0.35 * (1 + GST_RATE),
  },
};

export interface QuotaEvaluation {
  spendInr: number;
  budgetInr: number;
  utilizationPct: number;
  alertLevel: "ok" | "soft_limit_80" | "hard_limit_100";
  grossMarginInr: number;
  grossMarginPct: number;
}

export function createUsageEntry(params: {
  id: string;
  tenantId: string;
  metricType: UsageLedgerEntry["metricType"];
  quantity: number;
  paidBy?: "client" | "agency";
  referenceId?: string;
}): UsageLedgerEntry {
  const rate = UNIT_RATES_INR[params.metricType];
  const unitCostInr = Number(rate.inclGst.toFixed(6));
  const totalCostInr = Number((params.quantity * rate.inclGst).toFixed(4));
  return {
    id: params.id,
    tenantId: params.tenantId,
    metricType: params.metricType,
    quantity: params.quantity,
    unitCostInr,
    totalCostInr,
    paidBy: params.paidBy ?? "client",
    referenceId: params.referenceId,
    recordedAt: new Date().toISOString(),
  };
}

export function evaluateTenantQuota(
  entries: UsageLedgerEntry[],
  monthlyRetainerInr: number,
  budgetInr = 5000
): QuotaEvaluation {
  const spendInr = entries.reduce((sum, e) => sum + e.totalCostInr, 0);
  const agencySpendInr = entries
    .filter((e) => e.paidBy === "agency")
    .reduce((sum, e) => sum + e.totalCostInr, 0);

  const utilizationPct = budgetInr > 0 ? Math.round((spendInr / budgetInr) * 100) : 0;
  let alertLevel: QuotaEvaluation["alertLevel"] = "ok";
  if (utilizationPct >= 100) alertLevel = "hard_limit_100";
  else if (utilizationPct >= 80) alertLevel = "soft_limit_80";

  const grossMarginInr = Math.round(monthlyRetainerInr - agencySpendInr);
  const grossMarginPct =
    monthlyRetainerInr > 0
      ? Number(((grossMarginInr / monthlyRetainerInr) * 100).toFixed(1))
      : 0;

  return {
    spendInr: Number(spendInr.toFixed(2)),
    budgetInr,
    utilizationPct,
    alertLevel,
    grossMarginInr,
    grossMarginPct,
  };
}
