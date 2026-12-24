import type { LeadRecord, Order, ReviewRecord, Tenant } from "../../lib/types.ts";

export interface DailyBriefReport {
  tenantId: string;
  tenantName: string;
  dateLabel: string;
  leadsTotal: number;
  hotLeads: number;
  ordersTotal: number;
  deliveredOrders: number;
  revenueInr: number;
  estimatedCommissionSavedInr: number;
  avgRating: number;
  pendingEscalations: number;
  whatsappText: string;
}

/**
 * Generates the Daily 9 PM Executive Brief (ANA-01) & Monthly ROI metrics (ANA-02).
 * Assumes average aggregator commission saved on direct orders = 24% (Swiggy/Zomato baseline).
 */
export function buildDailyExecutiveBrief(params: {
  tenant: Tenant;
  orders: Order[];
  leads: LeadRecord[];
  reviews: ReviewRecord[];
}): DailyBriefReport {
  const { tenant, orders, leads, reviews } = params;
  const revenueInr = Math.round(
    orders
      .filter((o) => o.status !== "CANCELLED" && o.status !== "REJECTED")
      .reduce((sum, o) => sum + o.totalInr, 0)
  );
  const directOrders = orders.filter((o) => o.channel !== "pos");
  const estimatedCommissionSavedInr = Math.round(
    directOrders.reduce((sum, o) => sum + o.totalInr * 0.24, 0)
  );
  const deliveredOrders = orders.filter((o) => o.status === "DELIVERED").length;
  const hotLeads = leads.filter((l) => l.stage === "new" || l.stage === "booked").length;
  const pendingEscalations =
    leads.filter((l) => l.handoffMode === "human").length +
    reviews.filter((r) => r.rating <= 3 && r.status === "open").length;
  const avgRating =
    reviews.length > 0
      ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
      : 0;

  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
  }).format(new Date());

  const whatsappText = [
    `*${tenant.name} — Daily 9 PM Brief (${dateLabel})*`,
    `• Direct Orders: ${orders.length} (${deliveredOrders} delivered)`,
    `• Gross Revenue: ₹${revenueInr.toLocaleString("en-IN")}`,
    `• Est. Aggregator Commission Saved: ₹${estimatedCommissionSavedInr.toLocaleString("en-IN")}`,
    `• Leads: ${leads.length} total (${hotLeads} active)`,
    `• Avg Review Rating: ${avgRating || "N/A"}★`,
    `• Pending Escalations: ${pendingEscalations}`,
    `Open dashboard: /app`,
  ].join("\n");

  return {
    tenantId: tenant.id,
    tenantName: tenant.name,
    dateLabel,
    leadsTotal: leads.length,
    hotLeads,
    ordersTotal: orders.length,
    deliveredOrders,
    revenueInr,
    estimatedCommissionSavedInr,
    avgRating,
    pendingEscalations,
    whatsappText,
  };
}
