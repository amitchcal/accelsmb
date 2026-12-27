"use client";
import { useState } from "react";
import { DAYS, LOCALES, LOCALE_NAMES, MODULE_FLAGS, TENANT_STATUSES, VERTICALS, VERTICAL_PRESETS, contentAllowed, rupeesToPaise, type BusinessProfile, type ModuleFlag, type TenantDetail } from "@accelsmb/core";
import { Field, Note, Switch, api, useAction } from "@/components/client";

const MODULE_NAMES: Record<ModuleFlag, string> = { website: "Website", chatbot: "AI chatbot", voice: "AI voice", crm: "CRM", reviews: "Reviews", ordering: "Ordering", campaigns: "Campaigns", payments: "Payments", content: "Content calendar", content_social: "Content: social posts", content_google_posts: "Content: Google posts", content_articles: "Content: articles", content_areas: "Content: area pages", content_search_results: "Content: search results" };
const DAY_NAMES = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

export function SettingsForm({ tenant: t }: { tenant: TenantDetail }) {
  const { busy, note, run } = useAction();
  const [modules, setModules] = useState(t.modules);
  return (
    <form className="panel grid gap-5 p-5" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const status = String(f.get("status"));
      if (status === "suspended" && t.status !== "suspended" && !confirm(`Suspend ${t.name}? Its staff will be signed out until you reactivate it. No data is deleted.`)) return;
      void run(() => api.updateTenant(t.id, { name: f.get("name"), vertical: f.get("vertical"), status, customDomain: String(f.get("domain")).trim() || null, defaultLocale: f.get("locale"), modules, monthlyBudgetPaise: rupeesToPaise(Number(f.get("budget"))), retainerPaise: rupeesToPaise(Number(f.get("retainer"))), whatsappPhoneNumberId: String(f.get("waId")).trim() || null, voiceAgentId: String(f.get("voiceAgent")).trim() || null, voiceNumber: String(f.get("voiceNumber")).trim() || null }));
    }}>
      <h2 className="text-xl font-bold">Settings</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Business name">{(p) => <input {...p} name="name" defaultValue={t.name} required />}</Field>
        <Field label="Status">{(p) => <select {...p} name="status" defaultValue={t.status}>{TENANT_STATUSES.map((s) => <option key={s} value={s}>{s[0]!.toUpperCase() + s.slice(1)}</option>)}</select>}</Field>
        <Field label="Type of business">{(p) => <select {...p} name="vertical" defaultValue={t.vertical}>{VERTICALS.map((v) => <option key={v} value={v}>{VERTICAL_PRESETS[v].label}</option>)}</select>}</Field>
        <Field label="Main language">{(p) => <select {...p} name="locale" defaultValue={t.defaultLocale}>{LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}</select>}</Field>
        <Field label="Client's own domain" hint="Saved now. It works once the domain points here and CUSTOM_DOMAINS is switched on.">{(p) => <input {...p} name="domain" defaultValue={t.customDomain ?? ""} placeholder="order.example.in" autoCapitalize="none" spellCheck={false} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Budget (₹/month)">{(p) => <input {...p} name="budget" type="number" min={0} step="0.01" defaultValue={t.monthlyBudgetPaise / 100} required />}</Field>
          <Field label="Retainer (₹/month)">{(p) => <input {...p} name="retainer" type="number" min={0} step="0.01" defaultValue={t.retainerPaise / 100} required />}</Field>
        </div>
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="WhatsApp number id" hint="From Meta, digits only. Not the phone number itself.">{(p) => <input {...p} name="waId" inputMode="numeric" defaultValue={t.whatsappPhoneNumberId ?? ""} />}</Field>
        <Field label="Bolna agent id" hint="Links finished AI calls to this client.">{(p) => <input {...p} name="voiceAgent" defaultValue={t.voiceAgentId ?? ""} autoCapitalize="none" spellCheck={false} />}</Field>
        <Field label="Number customers call" hint="Links missed calls to this client.">{(p) => <input {...p} name="voiceNumber" type="tel" defaultValue={t.voiceNumber ?? ""} />}</Field>
      </div>
      <fieldset><legend className="font-semibold">Modules</legend>
        <div className="mt-1 grid sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-4">{MODULE_FLAGS.filter((m) => !m.startsWith("content") || contentAllowed(t.vertical)).map((m) => <div key={m} className="flex items-center justify-between"><span>{MODULE_NAMES[m]}</span><Switch on={!!modules[m]} label={MODULE_NAMES[m]} onChange={(v) => setModules({ ...modules, [m]: v })} /></div>)}</div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4"><button className="btn-main" disabled={busy}>Save settings</button><Note note={note} /></div>
    </form>
  );
}

export function ProfileForm({ id, profile: p0 }: { id: string; profile: BusinessProfile }) {
  const { busy, note, run } = useAction();
  const [hours, setHours] = useState(p0.hours);
  const text = (name: Exclude<keyof BusinessProfile, "hours" | "socialLinks">, label: string, type = "text") => <Field label={label}>{(p) => <input {...p} name={name} type={type} defaultValue={p0[name]} />}</Field>;
  return (
    <form className="panel grid gap-5 p-5" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); void run(() => api.saveProfile(id, { ...f, hours, socialLinks: String(f.social).split(/\s+/).filter(Boolean) })); }}>
      <div><h2 className="text-xl font-bold">Business profile</h2><p className="text-muted">The website, chatbot and voice agent all answer from this.</p></div>
      <div className="grid gap-5 sm:grid-cols-2">
        {text("legalName", "Legal name")}{text("phone", "Phone", "tel")}{text("whatsapp", "WhatsApp number", "tel")}{text("email", "Email", "email")}{text("address", "Address")}{text("city", "City")}
        <div className="sm:col-span-2">{text("googleReviewUrl", "Google review link", "url")}</div>
        <div className="sm:col-span-2">{text("mapsUrl", "Google Maps link", "url")}</div>
        <div className="sm:col-span-2"><Field label="Other profiles" hint="Instagram, Facebook, Google Business Profile. One full link per line.">{(p) => <textarea {...p} name="social" rows={3} defaultValue={p0.socialLinks.join("\n")} />}</Field></div>
        <div className="sm:col-span-2"><Field label="About the business">{(p) => <textarea {...p} name="about" rows={4} defaultValue={p0.about} />}</Field></div>
      </div>
      <fieldset><legend className="font-semibold">Opening hours</legend>
        <div className="mt-2 grid gap-1">{DAYS.map((d) => {
          const h = hours[d];
          return (
            <div key={d} className="grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-3 sm:grid-cols-[8rem_auto_1fr]">
              <span>{DAY_NAMES[d]}</span><Switch on={!!h} label={`Open on ${DAY_NAMES[d]}`} onChange={(v) => setHours({ ...hours, [d]: v ? { open: "10:00", close: "21:00" } : null })} />
              {h ? <div className="col-span-2 flex items-center gap-2 pb-2 sm:col-span-1 sm:pb-0">
                <input type="time" aria-label={`${DAY_NAMES[d]} opens`} className="field max-w-36" value={h.open} required onChange={(e) => setHours({ ...hours, [d]: { ...h, open: e.target.value } })} />to
                <input type="time" aria-label={`${DAY_NAMES[d]} closes`} className="field max-w-36" value={h.close} required onChange={(e) => setHours({ ...hours, [d]: { ...h, close: e.target.value } })} />
              </div> : <span className="hidden text-muted sm:block">{h === null ? "Closed" : "Not set"}</span>}
            </div>);
        })}</div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4"><button className="btn-main" disabled={busy}>Save profile</button><Note note={note} /></div>
    </form>
  );
}
