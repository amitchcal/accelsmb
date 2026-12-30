import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/db/store";
import { assertAuthorized, resolveRequestClaims } from "@/lib/rbac";

const ToggleStockSchema = z.object({
  tenantId: z.string(),
  nodeId: z.string(),
  catalogItemId: z.string(),
  inStock: z.boolean(),
  stockQty: z.number().int().nonnegative().optional(),
});

export async function GET(req: NextRequest) {
  const claims = resolveRequestClaims(req.headers);
  const tenantId = req.nextUrl.searchParams.get("tenantId") ?? claims?.tenantId;
  const auth = assertAuthorized(claims, "stock:toggle", tenantId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const store = getStore();
  return NextResponse.json({
    inventory: store.inventory.filter((i) => !tenantId || i.tenantId === tenantId),
    catalog: store.catalog.filter((c) => !tenantId || c.tenantId === tenantId),
    nodes: store.nodes.filter((n) => !tenantId || n.tenantId === tenantId),
  });
}

export async function PATCH(req: NextRequest) {
  const parsed = ToggleStockSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const claims = resolveRequestClaims(req.headers);
  const auth = assertAuthorized(claims, "stock:toggle", parsed.data.tenantId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const store = getStore();
  const entry = store.inventory.find(
    (i) =>
      i.tenantId === parsed.data.tenantId &&
      i.nodeId === parsed.data.nodeId &&
      i.catalogItemId === parsed.data.catalogItemId
  );
  if (!entry) {
    return NextResponse.json({ error: "Inventory record not found" }, { status: 404 });
  }
  entry.inStock = parsed.data.inStock;
  if (parsed.data.stockQty !== undefined) entry.stockQty = parsed.data.stockQty;
  entry.updatedAt = new Date().toISOString();

  return NextResponse.json({ entry });
}
