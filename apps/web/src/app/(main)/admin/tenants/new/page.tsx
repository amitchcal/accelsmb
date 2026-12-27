import { listProspects } from "@/server/agency";
import { requirePage } from "@/server/page";
import { NewClient } from "./form";
export const metadata = { title: "Add client" };
export default async function Page({ searchParams }: { searchParams: Promise<{ prospect?: string | string[] }> }) {
  const who = await requirePage("admin", "tenants.manage"), { prospect } = await searchParams, p = prospect ? (await listProspects(who)).find((x) => x.id === prospect && !x.tenantId) : undefined;
  return <NewClient from={p ? { id: p.id, name: p.name, phone: p.phone ?? "" } : null} />;
}
