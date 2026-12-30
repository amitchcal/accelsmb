import { NextResponse } from "next/server";
import { findTenantByIdOrSlug, getStore } from "@/lib/db/store";
import { buildLlmsTxt } from "@/modules/seo-geo-aeo/audit";

export async function GET(
  _req: Request,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant: tenantKey } = await context.params;
  const tenant = findTenantByIdOrSlug(tenantKey);
  if (!tenant) {
    return new NextResponse("Not found", { status: 404 });
  }
  const store = getStore();
  const nodes = store.nodes.filter((n) => n.tenantId === tenant.id);
  const catalog = store.catalog.filter((c) => c.tenantId === tenant.id);
  const txt = buildLlmsTxt(tenant, nodes, catalog);

  return new NextResponse(txt, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
