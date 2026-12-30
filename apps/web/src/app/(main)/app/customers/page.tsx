import type { Locale } from "@accelsmb/core";
import { listLeads } from "@/server/inbox";
import { requirePage } from "@/server/page";
import { CustomerList } from "./list";
export const metadata = { title: "Customers" };
export default async function Customers() {
  const who = await requirePage("app", "crm.use");
  return <CustomerList tenantId={who.tenantId!} leads={await listLeads(who, who.tenantId!)} locale={who.locale as Locale} />;
}
