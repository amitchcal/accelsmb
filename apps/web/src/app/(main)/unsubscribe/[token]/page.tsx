import { notFound } from "next/navigation";
import { emailOwner } from "@/server/email";
import { letterOwner } from "@/server/outreach";
import { StopEmails } from "./form";
export const metadata = { title: "Stop emails", referrer: "no-referrer" };
export default async function UnsubscribePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, m = /^[A-Za-z0-9_-]{24}$/.test(token) ? (await letterOwner(token)) ?? (await emailOwner(token)) : null;
  if (!m) notFound();
  return <main className="mx-auto grid min-h-dvh max-w-md content-center gap-5 px-5"><h1 className="text-3xl font-bold">{m.business}</h1><StopEmails token={token} business={m.business} stopped={m.stopped} /></main>;
}
