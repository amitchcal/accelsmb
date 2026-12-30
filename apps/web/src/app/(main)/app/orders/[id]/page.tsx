import { notFound } from "next/navigation";
import type { Locale } from "@accelsmb/core";
import { HttpError } from "@/server/errors";
import { getOrder } from "@/server/orders";
import { listRiders } from "@/server/outlets";
import { requirePage } from "@/server/page";
import { OrderDetails } from "./view";
export const metadata = { title: "Order" };
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const who = await requirePage("app", "orders.manage"), { id } = await params, tenant = who.tenantId!;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const order = await getOrder(who, tenant, id).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  return <OrderDetails tenantId={tenant} initial={order} riders={(await listRiders(who, tenant)).filter((r) => r.isActive && (!r.outletId || r.outletId === order.outletId))} locale={who.locale as Locale} />;
}
