import type { Locale } from "@accelsmb/core";
import { listOutlets, listRiders } from "@/server/outlets";
import { requirePage } from "@/server/page";
import { RidersEditor } from "./editor";
export const metadata = { title: "Riders" };
export default async function Riders() {
  const who = await requirePage("app", "orders.manage"), id = who.tenantId!;
  return <RidersEditor tenantId={id} riders={await listRiders(who, id)} outlets={(await listOutlets(who, id)).filter((o) => o.isActive)} fixed={who.nodeId} locale={who.locale as Locale} />;
}
