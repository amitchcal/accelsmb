import Link from "next/link";
import { notFound } from "next/navigation";
import { VERTICAL_PRESETS, toolsFor, translate } from "@accelsmb/core";
import { Tool } from "@/components/tools";
import { HttpError } from "@/server/errors";
import { listOutlets } from "@/server/outlets";
import { requirePage } from "@/server/page";
import { getTenant, me } from "@/server/services";
export const metadata = { title: "Client" };
export default async function ClientToolPage({ params }: { params: Promise<{ id: string; tool: string }> }) {
  const who = await requirePage("admin", "tenants.manage"), { id, tool } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getTenant(who, id).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  const { capabilities } = await me(who), features = VERTICAL_PRESETS[t.vertical].features, tools = toolsFor({ capabilities, features, modules: t.modules }), found = tools.find((x) => x.id === tool);
  if (!found) notFound();
  const outlets = (await listOutlets(who, id)).filter((o) => o.isActive).map(({ id, name }) => ({ id, name }));
  return (
    <div className="grid gap-5"><Link href={`/admin/tenants/${id}`} className="inline-flex min-h-11 items-center justify-self-start font-semibold text-brand">{t.name}</Link>
      <nav aria-label="Tools" className="-mx-4 flex gap-1 overflow-x-auto px-4">{tools.map((x) => <Link key={x.id} href={`/admin/tenants/${id}/${x.id}`} aria-current={x.id === tool ? "page" : undefined} className={`${x.id === tool ? "btn-main" : "btn-quiet"} shrink-0`}>{translate("en", x.label)}</Link>)}</nav>
      <Tool key={`${id}${found.id}`} id={found.id} ctx={{ tenantId: id, locale: "en", caps: capabilities, features, outlets, outletId: null, agency: true }} /></div>
  );
}
