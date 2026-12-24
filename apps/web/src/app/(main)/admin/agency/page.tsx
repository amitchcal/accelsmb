import { agencyBrand } from "@/server/agency";
import { requirePage } from "@/server/page";
import { AgencyForm } from "./form";
export const metadata = { title: "Agency" };
export default async function AgencyPage() { await requirePage("admin", "tenants.manage"); return <AgencyForm value={await agencyBrand()} />; }
