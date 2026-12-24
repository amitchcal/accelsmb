import { notFound } from "next/navigation";
import { VERTICAL_PRESETS } from "@accelsmb/core";
import { CatalogEditor } from "@/components/catalog-editor";
import { StaffEditor } from "@/components/staff-editor";
import { HttpError } from "@/server/errors";
import { requirePage } from "@/server/page";
import { getTenant, listCatalog, listStaff } from "@/server/services";
import { ProfileForm, SettingsForm } from "./forms";

export const metadata = { title: "Client" };
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const who = await requirePage("admin", "tenants.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getTenant(who, id).catch((e) => { if (e instanceof HttpError && e.status === 404) notFound(); throw e; });
  const [items, staff] = await Promise.all([listCatalog(who, id), listStaff(who, id)]);
  const sections = [["settings", "Settings"], ["profile", "Business profile"], ["catalog", "Catalog"], ["staff", "Staff"]] as const;
  return (
    <div className="grid gap-6" key={id}>
      <div><h1 className="text-3xl font-bold">{t.name}</h1><p className="text-muted">{VERTICAL_PRESETS[t.vertical].label} · {t.slug} · {t.status}</p></div>
      <nav aria-label="Sections" className="sticky top-0 z-10 -mx-4 flex gap-1 overflow-x-auto bg-bg px-4 py-2">{sections.map(([h, l]) => <a key={h} href={`#${h}`} className="btn-quiet shrink-0">{l}</a>)}</nav>
      <section id="settings" className="scroll-mt-20"><SettingsForm tenant={t} /></section>
      <section id="profile" className="scroll-mt-20"><ProfileForm id={id} profile={t.profile} /></section>
      <section id="catalog" className="scroll-mt-20"><CatalogEditor tenantId={id} items={items} canEdit /></section>
      <section id="staff" className="scroll-mt-20"><StaffEditor tenantId={id} staff={staff} agency /></section>
    </div>
  );
}
