import type { Locale } from "@accelsmb/core";
import { StaffEditor } from "@/components/staff-editor";
import { listOutlets } from "@/server/outlets";
import { requirePage } from "@/server/page";
import { listStaff } from "@/server/services";
export const metadata = { title: "Team" };
export default async function Team() {
  const who = await requirePage("app", "staff.view");
  return <StaffEditor tenantId={who.tenantId!} staff={await listStaff(who, who.tenantId!)} me={who.role} outlets={(await listOutlets(who, who.tenantId!)).filter((o) => o.isActive)} locale={who.locale as Locale} />;
}
