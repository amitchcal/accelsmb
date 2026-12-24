import { requirePage } from "@/server/page";
import { allRequests } from "@/server/campaigns";
import { Requests } from "./list";
export const metadata = { title: "Requests" };
export default async function RequestsPage() { return <Requests initial={await allRequests(await requirePage("admin", "tenants.manage"))} />; }
