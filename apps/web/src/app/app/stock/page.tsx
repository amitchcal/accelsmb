import { can, type Locale } from "@accelsmb/core";
import { CatalogEditor } from "@/components/catalog-editor";
import { requirePage } from "@/server/page";
import { listCatalog } from "@/server/services";
export const metadata = { title: "Stock" };
export default async function Stock() {
  const who = await requirePage("app", "catalog.view");
  return <CatalogEditor tenantId={who.tenantId!} items={await listCatalog(who, who.tenantId!)} canEdit={can(who, "catalog.edit")} locale={who.locale as Locale} />;
}
