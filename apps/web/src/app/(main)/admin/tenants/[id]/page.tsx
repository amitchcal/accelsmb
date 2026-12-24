import { notFound } from "next/navigation";
import { VERTICAL_PRESETS } from "@accelsmb/core";
import { CatalogEditor } from "@/components/catalog-editor";
import { StaffEditor } from "@/components/staff-editor";
import { HttpError } from "@/server/errors";
import { requirePage } from "@/server/page";
import { getTenant, listCatalog, listStaff } from "@/server/services";
import { listAudits } from "@/server/audit";
import { siteContent, voiceScript } from "@/server/site";
import { siteUrl } from "@/server/site-url";
import { AuditPanel, FaqForm, VoiceScript, WebsiteForm } from "./website";
import { ProfileForm, SettingsForm } from "./forms";
import { OrderingForm, OutletsEditor, PaymentKeys } from "./ordering";
import { getOrdering, listOutlets } from "@/server/outlets";
import { paymentKeyId } from "@/server/payments";

export const metadata = { title: "Client" };
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const who = await requirePage("admin", "tenants.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getTenant(who, id).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  const [items, staff, content, audits, script, outlets, ordering, keyId] = await Promise.all([listCatalog(who, id), listStaff(who, id), siteContent(who, id), listAudits(who, id), voiceScript(who, id), listOutlets(who, id), getOrdering(who, id), paymentKeyId(id)]);
  const url = siteUrl({ slug: t.slug, domain: t.customDomain });
  const sections = [["settings", "Settings"], ["profile", "Business profile"], ["website", "Website"], ["questions", "Questions"], ["audit", "Audit"], ["voice", "AI voice"], ["catalog", "Catalog"], ["ordering", "Ordering"], ["staff", "Staff"]] as const;
  return (
    <div className="grid gap-6" key={id}>
      <div><h1 className="text-3xl font-bold">{t.name}</h1><p className="text-muted">{VERTICAL_PRESETS[t.vertical].label} · {t.slug} · {t.status}</p></div>
      <nav aria-label="Sections" className="sticky top-0 z-10 -mx-4 flex gap-1 overflow-x-auto bg-bg px-4 py-2">{sections.map(([h, l]) => <a key={h} href={`#${h}`} className="btn-quiet shrink-0">{l}</a>)}</nav>
      <section id="settings" className="scroll-mt-20"><SettingsForm tenant={t} /></section>
      <section id="profile" className="scroll-mt-20"><ProfileForm id={id} profile={t.profile} /></section>
      <section id="website" className="scroll-mt-20"><WebsiteForm id={id} brand={t.brand} media={content.media} url={url} live={t.modules.website && t.status !== "suspended"} /></section>
      <section id="questions" className="scroll-mt-20"><FaqForm id={id} faqs={content.faqs} /></section>
      <section id="audit" className="scroll-mt-20"><AuditPanel id={id} audits={audits} live={t.modules.website && t.status !== "suspended"} /></section>
      <section id="voice" className="scroll-mt-20"><VoiceScript script={script} /></section>
      <section id="catalog" className="scroll-mt-20"><CatalogEditor tenantId={id} items={items} canEdit /></section>
      <section id="ordering" className="grid scroll-mt-20 gap-6"><OrderingForm id={id} value={ordering} usualMinutes={VERTICAL_PRESETS[t.vertical].prepSlaMinutes ?? 45} on={t.modules.ordering} /><OutletsEditor id={id} outlets={outlets} /><PaymentKeys id={id} keyId={keyId} /></section>
      <section id="staff" className="scroll-mt-20"><StaffEditor tenantId={id} staff={staff} agency outlets={outlets} /></section>
    </div>
  );
}
