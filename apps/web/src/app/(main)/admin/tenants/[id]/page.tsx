import { notFound } from "next/navigation";
import Link from "next/link";
import { VERTICAL_PRESETS, toolsFor, translate } from "@accelsmb/core";
import { CatalogEditor } from "@/components/catalog-editor";
import { StaffEditor } from "@/components/staff-editor";
import { HttpError } from "@/server/errors";
import { requirePage } from "@/server/page";
import { getTenant, listCatalog, listStaff, me } from "@/server/services";
import { listAudits } from "@/server/audit";
import { siteContent, voiceScript } from "@/server/site";
import { siteUrl } from "@/server/site-url";
import { AuditPanel, FaqForm, VoiceScript, WebsiteForm } from "./website";
import { ProfileForm, SettingsForm } from "./forms";
import { ConnectionsForm, GrowthForm } from "./growth";
import { getGrowth } from "@/server/agency";
import { listConnections } from "@/server/incoming";
import { OrderingForm, OutletsEditor, PaymentKeys } from "./ordering";
import { switchesView } from "@/server/switches";
import { SwitchBoard } from "./switches";
import { getOrdering, listOutlets } from "@/server/outlets";
import { paymentKeyId } from "@/server/payments";

export const metadata = { title: "Client" };
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const who = await requirePage("admin", "tenants.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getTenant(who, id).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  const [growth, connections, mine] = await Promise.all([getGrowth(who, id), listConnections(who, id), me(who)]), tools = toolsFor({ capabilities: mine.capabilities, features: t.features, modules: t.modules }), switches = await switchesView(who, id);
  const [items, staff, content, audits, script, outlets, ordering, keyId] = await Promise.all([listCatalog(who, id), listStaff(who, id), siteContent(who, id), listAudits(who, id), voiceScript(who, id), listOutlets(who, id), getOrdering(who, id), paymentKeyId(id)]);
  const url = siteUrl({ slug: t.slug, domain: t.customDomain });
  const sections = [["settings", "Settings"], ["switches", "Features"], ["profile", "Business profile"], ["website", "Website"], ["questions", "Questions"], ["audit", "Audit"], ["voice", "AI voice"], ["catalog", "Catalog"], ["ordering", "Ordering"], ["growth", "Rewards"], ["connections", "Connections"], ["staff", "Staff"]] as const;
  return (
    <div className="grid gap-6" key={id}>
      <div><h1 className="text-3xl font-bold">{t.name}</h1><p className="text-muted">{VERTICAL_PRESETS[t.vertical].label} · {t.slug} · {t.status}</p></div>
      <nav aria-label="Tools" className="flex flex-wrap gap-2">{tools.map((x) => <Link key={x.id} href={`/admin/tenants/${id}/${x.id}`} className="btn-quiet">{translate("en", x.label)}</Link>)}</nav>
      <nav aria-label="Sections" className="sticky top-0 z-10 -mx-4 flex gap-1 overflow-x-auto bg-bg px-4 py-2">{sections.map(([h, l]) => <a key={h} href={`#${h}`} className="btn-quiet shrink-0">{l}</a>)}</nav>
      <section id="settings" className="scroll-mt-20"><SettingsForm tenant={t} /></section>
      <section id="switches" className="scroll-mt-20"><SwitchBoard id={id} view={switches} /></section>
      <section id="profile" className="scroll-mt-20"><ProfileForm id={id} profile={t.profile} /></section>
      <section id="website" className="scroll-mt-20"><WebsiteForm id={id} brand={t.brand} media={content.media} url={url} live={t.modules.website && t.status !== "suspended"} /></section>
      <section id="questions" className="scroll-mt-20"><FaqForm id={id} faqs={content.faqs} /></section>
      <section id="audit" className="scroll-mt-20"><AuditPanel id={id} audits={audits} live={t.modules.website && t.status !== "suspended"} /></section>
      <section id="voice" className="scroll-mt-20"><VoiceScript script={script} /></section>
      <section id="catalog" className="scroll-mt-20"><CatalogEditor tenantId={id} items={items} canEdit /></section>
      <section id="ordering" className="grid scroll-mt-20 gap-6"><OrderingForm id={id} value={ordering} usualMinutes={VERTICAL_PRESETS[t.vertical].prepSlaMinutes ?? 45} on={t.modules.ordering} /><OutletsEditor id={id} outlets={outlets} /><PaymentKeys id={id} keyId={keyId} /></section>
      <section id="growth" className="scroll-mt-20"><GrowthForm id={id} value={growth} catering={t.features.includes("catering")} /></section>
      <section id="connections" className="scroll-mt-20"><ConnectionsForm id={id} list={connections} /></section>
      <section id="staff" className="scroll-mt-20"><StaffEditor tenantId={id} staff={staff} me="agency_admin" outlets={outlets} /></section>
    </div>
  );
}
