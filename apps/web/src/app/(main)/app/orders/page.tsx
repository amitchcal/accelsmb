import { notFound } from "next/navigation";
import type { Locale } from "@accelsmb/core";
import { listOrders } from "@/server/orders";
import { listOutlets } from "@/server/outlets";
import { requirePage } from "@/server/page";
import { me } from "@/server/services";
import { OrderBoard } from "./board";
export const metadata = { title: "Orders" };
export default async function Orders() {
  const who = await requirePage("app", "orders.manage"), id = who.tenantId!;
  if (!(await me(who)).modules?.ordering) notFound();
  const [orders, outlets] = await Promise.all([listOrders(who, id), listOutlets(who, id)]);
  return <OrderBoard tenantId={id} initial={orders} outlets={outlets.filter((o) => o.isActive)} locale={who.locale as Locale} />;
}
