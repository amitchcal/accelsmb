import type { Locale } from "@accelsmb/core";
import { listFeedback } from "@/server/inbox";
import { requirePage } from "@/server/page";
import { FeedbackList } from "./list";
export const metadata = { title: "Feedback" };
export default async function FeedbackPage() {
  const who = await requirePage("app", "crm.use");
  return <FeedbackList tenantId={who.tenantId!} items={await listFeedback(who, who.tenantId!)} locale={who.locale as Locale} />;
}
