import type { Principal } from "@accelsmb/core";
import { getDb } from "./db";

/** Automatic work for one business runs with that business's own rights, never with the agency's. */
export const bot = (tenantId: string): Pick<Principal, "role" | "tenantId"> => ({ role: "operator", tenantId });

const usdToPaise = () => (Number(process.env.USD_INR) || 92.89) * 100;
/** Estimates for the budget meter, from the blueprint's rates of 24 December 2026. The provider's own bill is the real figure. */
export const COST = {
  llm: (tokensIn: number, tokensOut: number) => ((tokensIn * 0.3 + tokensOut * 2.5) / 1e6) * usdToPaise(),
  cents: (cents: number) => (cents / 100) * usdToPaise(),
  whatsapp: { marketing: 86.31 * 1.18, utility: 11.5 * 1.18, service: 11.5 * 1.18 },
};
export async function recordUsage(tenantId: string, metric: string, quantity: number, costPaise: number, paidBy: "client" | "agency" = "client") {
  await (await getDb()).system((tx) => tx.query("insert into usage_ledger (tenant_id, metric, quantity, cost_paise, paid_by) values ($1,$2,$3,$4,$5)", [tenantId, metric, quantity, costPaise.toFixed(4), paidBy]));
}
/** Replies inside 24 hours are free for the first 1,000 a month. */
export async function recordWhatsApp(tenantId: string, kind: keyof typeof COST.whatsapp) {
  await (await getDb()).system((tx) => tx.query(
    `insert into usage_ledger (tenant_id, metric, quantity, cost_paise, paid_by)
     select $1, $2, 1, case when $2 = 'whatsapp_service' and (select count(*) from usage_ledger where tenant_id = $1 and metric = $2 and recorded_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') < 1000 then 0 else $3::numeric end, 'client'`,
    [tenantId, `whatsapp_${kind}`, COST.whatsapp[kind].toFixed(4)]));
}
