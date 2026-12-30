import { OperatorDashboard } from "@/components/OperatorDashboard";
import { buildDailyExecutiveBrief } from "@/core/reporting/roi";
import { getStore } from "@/lib/db/store";

export const dynamic = "force-dynamic";

export default function OperatorAppPage() {
  const store = getStore();
  const tenant = store.tenants[0];
  const orders = store.orders.filter((o) => o.tenantId === tenant.id);
  const leads = store.leads.filter((l) => l.tenantId === tenant.id);
  const inventory = store.inventory.filter((i) => i.tenantId === tenant.id);
  const catalog = store.catalog.filter((c) => c.tenantId === tenant.id);
  const nodes = store.nodes.filter((n) => n.tenantId === tenant.id);
  const reviews = store.reviews.filter((r) => r.tenantId === tenant.id);
  const dailyBrief = buildDailyExecutiveBrief({ tenant, orders, leads, reviews });

  return (
    <OperatorDashboard
      tenantId={tenant.id}
      tenantName={tenant.name}
      initialOrders={orders}
      initialLeads={leads}
      initialInventory={inventory}
      catalog={catalog}
      nodes={nodes}
      reviews={reviews}
      dailyBrief={dailyBrief}
    />
  );
}
