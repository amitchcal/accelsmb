import { notFound } from "next/navigation";
import { HttpError } from "@/server/errors";
import { riderJob } from "@/server/orders";
import { RiderPage } from "./rider";
export const metadata = { title: "Delivery", referrer: "no-referrer" };
export const dynamic = "force-dynamic";
export default async function Dispatch({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{24}$/.test(token)) notFound();
  return <RiderPage token={token} initial={await riderJob(token).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; })} />;
}
