import { notFound } from "next/navigation";
import { StorefrontOrdering } from "@/components/StorefrontOrdering";
import { findTenantByIdOrSlug, getStore } from "@/lib/db/store";

export const dynamic = "force-dynamic";

export default async function TenantOrderPage({
  params,
}: {
  params: Promise<{ tenant: string }>;
}) {
  const { tenant: tenantKey } = await params;
  const tenant = findTenantByIdOrSlug(tenantKey);
  if (!tenant) notFound();

  const store = getStore();
  const catalog = store.catalog.filter((c) => c.tenantId === tenant.id);

  return (
    <StorefrontOrdering
      tenantId={tenant.id}
      tenantName={tenant.name}
      catalog={catalog}
    />
  );
}
