import { requirePage } from "@/server/page";
import { NewClient } from "./form";
export const metadata = { title: "Add client" };
export default async function Page() { await requirePage("admin", "tenants.manage"); return <NewClient />; }
