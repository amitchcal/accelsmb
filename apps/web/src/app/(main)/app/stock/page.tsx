import Link from "next/link";
import { can, translate, type Locale } from "@accelsmb/core";
import { CatalogEditor } from "@/components/catalog-editor";
import { requirePage } from "@/server/page";
import { listOutlets, outletCatalog } from "@/server/outlets";
import { listCatalog } from "@/server/services";
export const metadata = { title: "Stock" };
export default async function Stock({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const who = await requirePage("app", "catalog.view"), locale = who.locale as Locale, id = who.tenantId!, outlets = (await listOutlets(who, id)).filter((o) => o.isActive);
  const { outlet } = await searchParams, picked = outlets.length > 1 ? outlets.find((o) => o.id === outlet) : undefined;
  const tab = (on: boolean) => `btn shrink-0 ${on ? "bg-brand text-white" : "border border-line bg-panel"}`;
  return (
    <div className="grid gap-4">
      {outlets.length > 1 && <nav aria-label={translate(locale, "outlet")} className="flex gap-2 overflow-x-auto"><Link href="/app/stock" aria-current={!picked} className={tab(!picked)}>{translate(locale, "allOutlets")}</Link>{outlets.map((o) => <Link key={o.id} href={`/app/stock?outlet=${o.id}`} aria-current={picked?.id === o.id} className={tab(picked?.id === o.id)}>{o.name}</Link>)}</nav>}
      <CatalogEditor key={picked?.id ?? "all"} tenantId={id} outletId={picked?.id ?? null} items={picked ? await outletCatalog(who, id, picked.id) : await listCatalog(who, id)} canEdit={!picked && can(who, "catalog.edit")} locale={locale} />
    </div>
  );
}
