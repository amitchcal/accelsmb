import { can, toolsFor, type Locale } from "@accelsmb/core";
import { requirePage } from "@/server/page";
import { pushPublicKey } from "@/server/push";
import { me } from "@/server/services";
import { SettingsPanel } from "./panel";
export const metadata = { title: "Settings" };
export default async function SettingsPage() {
  const who = await requirePage("app"), mine = await me(who);
  return <SettingsPanel name={who.name} phone={who.phone} locale={who.locale as Locale} pushKey={pushPublicKey()} team={can(who, "staff.view")} ordering={!!mine.modules?.ordering} reviews={!!mine.modules?.reviews} crm={!!mine.modules?.crm} tools={toolsFor(mine)} />;
}
