import { notFound } from "next/navigation";
import type { Locale } from "@accelsmb/core";
import { HttpError } from "@/server/errors";
import { getChat } from "@/server/inbox";
import { requirePage } from "@/server/page";
import { ChatView } from "./chat";
export const metadata = { title: "Chat" };
export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const who = await requirePage("app", "inbox.use"), { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const chat = await getChat(who, who.tenantId!, id).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  return <ChatView tenantId={who.tenantId!} initial={chat} locale={who.locale as Locale} />;
}
