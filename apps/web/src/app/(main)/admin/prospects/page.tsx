import { listProspects } from "@/server/agency";
import { requirePage } from "@/server/page";
import { Prospects } from "./list";
export const metadata = { title: "Prospects" };
export default async function ProspectsPage() { return <Prospects initial={await listProspects(await requirePage("admin", "tenants.manage"))} />; }
