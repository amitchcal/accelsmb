"use client";
import Link from "next/link";
import { useState } from "react";
import { LEAD_STAGES, translate, when, type Lead, type LeadStage, type Locale, type MessageKey } from "@accelsmb/core";
import { Field, Note, api, useAction } from "@/components/client";

export function CustomerList({ tenantId, leads, locale }: { tenantId: string; leads: Lead[]; locale: Locale }) {
  const t = (k: MessageKey) => translate(locale, k);
  const { busy, note, run } = useAction(locale);
  const [q, setQ] = useState(""), [stage, setStage] = useState<LeadStage | "">(""), [adding, setAdding] = useState(false);
  const digits = q.replace(/\D/g, ""), shown = leads.filter((l) => (!stage || l.stage === stage) && (l.name.toLowerCase().includes(q.trim().toLowerCase()) || (digits.length > 2 && !!l.phone?.includes(digits))));
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t("customers")}</h1><button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("addCustomer")}</button></div>
      {adding && <form className="panel grid gap-4 border-brand p-5 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await run(() => api.createLead(tenantId, { name: f.get("name"), phone: f.get("phone") }))) setAdding(false); }}>
        <Field label={t("name")}>{(p) => <input {...p} name="name" required maxLength={120} autoFocus />}</Field><Field label={t("phone")}>{(p) => <input {...p} name="phone" type="tel" required />}</Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn-main" disabled={busy}>{t("save")}</button><button type="button" className="btn-quiet" onClick={() => setAdding(false)}>{t("cancel")}</button><Note note={note} /></div></form>}
      {leads.length === 0 ? <p className="panel p-5 text-muted">{t("noCustomers")}</p> : <>
        <div className="flex gap-3"><input type="search" className="field" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("searchCustomers")} placeholder={t("searchCustomers")} />
          <select className="field max-w-40" aria-label={t("stage")} value={stage} onChange={(e) => setStage(e.target.value as LeadStage | "")}><option value="">{t("allStages")}</option>{LEAD_STAGES.map((s) => <option key={s} value={s}>{t(`stage_${s}`)}</option>)}</select></div>
        {shown.length === 0 ? <p className="panel p-5 text-muted">{t("noCustomerMatch")}</p> : <ul className="panel divide-y divide-line overflow-hidden">{shown.map((l) => (
          <li key={l.id}><Link href={`/app/customers/${l.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-tint"><span className="min-w-0"><span className="block truncate font-bold">{l.name || l.phone}</span><span className="block text-muted">{l.phone}</span></span><span className="shrink-0 text-right"><span className="block font-semibold">{t(`stage_${l.stage}`)}</span><span className="block text-sm text-muted">{when(l.lastInteractionAt, locale)}</span></span></Link></li>))}</ul>}</>}
    </div>
  );
}
