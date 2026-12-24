"use client";
import { useState } from "react";
import { TOGGLES, translate, type Locale, type MessageKey, type StaffMember, type Toggle } from "@accelsmb/core";
import { Field, Note, Switch, api, useAction } from "./client";

const NAMES: Record<Toggle, string> = { can_edit_catalog: "Edit catalog and prices", can_send_broadcast: "Send broadcasts", can_view_analytics: "See reports", can_manage_staff: "Manage staff" };

/** `agency` may appoint managers and set their permissions; a manager may only add and pause plain staff. */
export function StaffEditor({ tenantId, staff, agency, outlets = [], locale = "en" }: { outlets?: { id: string; name: string }[]; tenantId: string; staff: StaffMember[]; agency: boolean; locale?: Locale }) {
  const { busy, note, run } = useAction(locale);
  const t = (k: MessageKey) => translate(locale, k);
  const [adding, setAdding] = useState(false);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t("team")}</h2><button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("addPerson")}</button></div>
      <Note note={note} />
      {adding && (
        <form className="panel grid gap-4 border-brand p-5 sm:grid-cols-3" onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (await run(() => api.createStaff(tenantId, { name: f.get("name"), phone: f.get("phone"), role: f.get("role") ?? "operator" }))) setAdding(false);
        }}>
          <Field label={t("name")}>{(p) => <input {...p} name="name" required minLength={2} autoFocus />}</Field>
          <Field label={t("phone")}>{(p) => <input {...p} name="phone" type="tel" required />}</Field>
          {agency && <Field label="Role">{(p) => <select {...p} name="role"><option value="operator">{t("roleStaff")}</option><option value="delegated_manager">{t("roleManager")}</option></select>}</Field>}
          <div className="flex gap-3 sm:col-span-3"><button className="btn-main" disabled={busy}>{t("addPerson")}</button><button type="button" className="btn-quiet" onClick={() => setAdding(false)}>{t("cancel")}</button></div>
        </form>)}
      <ul className="panel divide-y divide-line">{staff.map((u) => (
        <li key={u.id} className="grid gap-2 p-4">
          <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="font-semibold">{u.name}</p><p className="text-sm text-muted">{u.phone} · {t(u.role === "operator" ? "roleStaff" : "roleManager")}{u.isActive ? "" : ` · ${t("paused")}`}</p></div>
            {(agency || u.role === "operator") && <Switch on={u.isActive} disabled={busy} label={`${u.name}: ${t("canSignIn")}`} onChange={(isActive) => void run(() => api.updateStaff(tenantId, u.id, { isActive }))} />}</div>
          {agency && outlets.length > 1 && <label className="flex flex-wrap items-center justify-between gap-2"><span>{t("outlet")}</span><select className="field max-w-64" disabled={busy} value={u.outletId ?? ""} onChange={(e) => void run(() => api.updateStaff(tenantId, u.id, { outletId: e.target.value || null }))}><option value="">{t("allOutlets")}</option>{outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
          {agency && <div className="flex items-center justify-between"><span>{t("getsBrief")}</span><Switch on={u.getsBrief} disabled={busy} label={`${u.name}: ${t("getsBrief")}`} onChange={(getsBrief) => void run(() => api.updateStaff(tenantId, u.id, { getsBrief }))} /></div>}
          {agency && u.role === "delegated_manager" && <div className="grid sm:grid-cols-2 sm:gap-x-8">{TOGGLES.map((k) => <div key={k} className="flex items-center justify-between"><span>{NAMES[k]}</span><Switch on={u.toggles[k] === true} disabled={busy} label={`${u.name}: ${NAMES[k]}`} onChange={(v) => void run(() => api.updateStaff(tenantId, u.id, { toggles: { ...u.toggles, [k]: v } }))} /></div>)}</div>}
        </li>))}</ul>
    </div>
  );
}
