"use client";
import Link from "next/link";
import { useState } from "react";
import { translate, type Locale, type MessageKey, type Outlet, type Rider } from "@accelsmb/core";
import { Field, Note, Switch, api, useAction } from "@/components/client";
export function RidersEditor({ tenantId, riders, outlets, fixed, locale }: { tenantId: string; riders: Rider[]; outlets: Outlet[]; fixed: string | null; locale: Locale }) {
  const t = (k: MessageKey) => translate(locale, k), { busy, note, run } = useAction(locale), [adding, setAdding] = useState(false);
  return (
    <div className="grid gap-4"><Link href="/app/orders" className="inline-flex min-h-11 items-center justify-self-start font-semibold text-brand">{t("orders")}</Link>
      <div className="flex items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t("riders")}</h1><button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("addRider")}</button></div>
      <Note note={note} />
      {adding && <form className="panel grid gap-4 border-brand p-5 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await run(() => api.createRider(tenantId, { name: f.get("name"), phone: f.get("phone"), outletId: f.get("outlet") || null }))) setAdding(false); }}>
        <Field label={t("name")}>{(p) => <input {...p} name="name" required minLength={2} autoFocus />}</Field><Field label={t("phone")}>{(p) => <input {...p} name="phone" type="tel" required />}</Field>
        {!fixed && outlets.length > 1 && <Field label={t("outlet")}>{(p) => <select {...p} name="outlet"><option value="">{t("allOutlets")}</option>{outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}</Field>}
        <div className="flex gap-3 sm:col-span-2"><button className="btn-main" disabled={busy}>{t("addRider")}</button><button type="button" className="btn-quiet" onClick={() => setAdding(false)}>{t("cancel")}</button></div></form>}
      {riders.length ? <ul className="panel divide-y divide-line">{riders.map((r) => <li key={r.id} className="flex items-center gap-3 py-2 pl-4 pr-2"><div className="min-w-0 flex-1"><p className="font-semibold">{r.name}</p><p className="text-sm text-muted">{r.phone}{outlets.length > 1 && `, ${outlets.find((o) => o.id === r.outletId)?.name ?? t("allOutlets")}`}{!r.isActive && `, ${t("paused")}`}</p></div>
        <Switch on={r.isActive} disabled={busy || (!!fixed && r.outletId !== fixed)} label={r.name} onChange={(isActive) => void run(() => api.updateRider(tenantId, r.id, { name: r.name, phone: r.phone, outletId: r.outletId, isActive }))} /></li>)}</ul> : <p className="panel p-5 text-muted">{t("noRiders")}</p>}
    </div>
  );
}
