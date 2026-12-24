import { notFound } from "next/navigation";
import { RiderDispatchClient } from "@/components/RiderDispatchClient";
import { getStore } from "@/lib/db/store";

export const dynamic = "force-dynamic";

export default async function RiderDispatchPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const store = getStore();
  const fulfillment = store.fulfillments.find((f) => f.riderToken === token);
  if (!fulfillment) notFound();

  const order = store.orders.find((o) => o.id === fulfillment.orderId);
  const node = order ? store.nodes.find((n) => n.id === order.nodeId) : undefined;

  return (
    <RiderDispatchClient
      token={token}
      initialFulfillment={fulfillment}
      order={order}
      node={node}
    />
  );
}
