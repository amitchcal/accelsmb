import type { Locale } from "@accelsmb/core";
import { listChats } from "@/server/inbox";
import { requirePage } from "@/server/page";
import { InboxList } from "./list";
export const metadata = { title: "Inbox" };
export default async function Inbox() {
  const who = await requirePage("app", "inbox.use");
  return <InboxList tenantId={who.tenantId!} initial={await listChats(who, who.tenantId!)} locale={who.locale as Locale} />;
}
