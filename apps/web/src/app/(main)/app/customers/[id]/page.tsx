import { notFound } from "next/navigation";
import type { Locale } from "@accelsmb/core";
import { HttpError } from "@/server/errors";
import { getLead } from "@/server/inbox";
import { requirePage } from "@/server/page";
import { CustomerView } from "./view";
export const metadata = { title: "Customer" };
export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const who = await requirePage("app", "crm.use"), { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const lead = await getLead(who, who.tenantId!, id).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  return <CustomerView tenantId={who.tenantId!} lead={lead} locale={who.locale as Locale} />;
}
