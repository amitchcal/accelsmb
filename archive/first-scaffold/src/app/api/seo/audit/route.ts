import { NextRequest, NextResponse } from "next/server";
import { findTenantByIdOrSlug, getStore } from "@/lib/db/store";
import { runSeoGeoAeoAudit } from "@/modules/seo-geo-aeo/audit";

export async function GET(req: NextRequest) {
  const tenantKey = req.nextUrl.searchParams.get("tenant") ?? "spicecraft";
  const tenant = findTenantByIdOrSlug(tenantKey);
  if (!tenant) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }
  const store = getStore();
  const nodes = store.nodes.filter((n) => n.tenantId === tenant.id);
  const catalog = store.catalog.filter((c) => c.tenantId === tenant.id);
  const report = runSeoGeoAeoAudit(tenant, nodes, catalog);
  return NextResponse.json(report);
}
