import { notFound } from "next/navigation";
import { toolsFor, translate, type Locale } from "@accelsmb/core";
import { Tool } from "@/components/tools";
import { agencyBrand } from "@/server/agency";
import { listOutlets } from "@/server/outlets";
import { requirePage } from "@/server/page";
import { me } from "@/server/services";
type Props = { params: Promise<{ tool: string }> };
const find = async ({ params }: Props) => { const who = await requirePage("app"), mine = await me(who), { tool } = await params; return { who, mine, tool: toolsFor(mine).find((t) => t.id === tool) }; };
export async function generateMetadata(p: Props) { const { who, tool } = await find(p); return { title: tool ? translate(who.locale as Locale, tool.label) : undefined }; }
export default async function ToolPage(p: Props) {
  const { who, mine, tool } = await find(p);
  if (!tool) notFound();
  const outlets = (await listOutlets(who, who.tenantId!)).filter((o) => o.isActive).map(({ id, name }) => ({ id, name }));
  return <Tool key={tool.id} id={tool.id} ctx={{ tenantId: who.tenantId!, locale: who.locale as Locale, caps: mine.capabilities, features: mine.features, outlets, outletId: who.nodeId, agency: false, supportPhone: tool.id === "support" ? (await agencyBrand()).supportPhone : "" }} />;
}
