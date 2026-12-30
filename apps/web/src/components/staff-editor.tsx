"use client";
import { useState } from "react";
import { TOGGLES, canManageRole, translate, type Locale, type MessageKey, type Role, type StaffMember, type Toggle } from "@accelsmb/core";
import { Field, Note, Switch, api, useAction } from "./client";

const ROLES: [Role, MessageKey, MessageKey][] = [["operator", "roleShop", "role_shopHelp"], ["delegated_manager", "roleManager", "role_managerHelp"], ["owner", "roleOwner", "role_ownerHelp"]];

/** `me` is the role of the person using it. Owners and the agency decide who may see what; a manager may only add and pause shop staff. */
export function StaffEditor({ tenantId, staff, me, outlets = [], locale = "en" }: { outlets?: { id: string; name: string }[]; tenantId: string; staff: StaffMember[]; me: Role; locale?: Locale }) {
  const { busy, note, run } = useAction(locale);
  const t = (k: MessageKey) => translate(locale, k);
  const [adding, setAdding] = useState(false), [role, setRole] = useState<Role>("operator"), decides = me === "agency_admin" || me === "owner", mayGive = ROLES.filter(([r]) => canManageRole(me, r)), roleName = (r: Role) => t(ROLES.find(([x]) => x === r)?.[1] ?? "roleShop");
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t("team")}</h2><button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("addPerson")}</button></div>
      <Note note={note} />
      {adding && (
        <form className="panel grid gap-4 border-brand p-5 sm:grid-cols-3" onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (await run(() => api.createStaff(tenantId, { name: f.get("name"), phone: f.get("phone"), role }))) setAdding(false);
        }}>
          <Field label={t("name")}>{(p) => <input {...p} name="name" required minLength={2} autoFocus />}</Field>
          <Field label={t("phone")}>{(p) => <input {...p} name="phone" type="tel" required />}</Field>
          {mayGive.length > 1 && <Field label={t("roleLabel")} hint={t(ROLES.find(([r]) => r === role)![2])}>{(p) => <select {...p} value={role} onChange={(e) => setRole(e.target.value as Role)}>{mayGive.map(([r, l]) => <option key={r} value={r}>{t(l)}</option>)}</select>}</Field>}
          <div className="flex gap-3 sm:col-span-3"><button className="btn-main" disabled={busy}>{t("addPerson")}</button><button type="button" className="btn-quiet" onClick={() => setAdding(false)}>{t("cancel")}</button></div>
        </form>)}
      <ul className="panel divide-y divide-line">{staff.map((u) => { const mine = decides && canManageRole(me, u.role); return (
        <li key={u.id} className="grid gap-2 p-4">
          <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="font-semibold">{u.name}</p><p className="text-sm text-muted">{u.phone} · {roleName(u.role)}{u.isActive ? "" : ` · ${t("paused")}`}</p></div>
            {canManageRole(me, u.role) && <Switch on={u.isActive} disabled={busy} label={`${u.name}: ${t("canSignIn")}`} onChange={(isActive) => void run(() => api.updateStaff(tenantId, u.id, { isActive }))} />}</div>
          {mine && <label className="flex flex-wrap items-center justify-between gap-2"><span>{t("roleLabel")}</span><select className="field max-w-64" disabled={busy} value={u.role} onChange={(e) => void run(() => api.updateStaff(tenantId, u.id, { role: e.target.value }))}>{mayGive.map(([r, l]) => <option key={r} value={r}>{t(l)}</option>)}</select></label>}
          {mine && u.role !== "owner" && outlets.length > 1 && <label className="flex flex-wrap items-center justify-between gap-2"><span>{t("outlet")}</span><select className="field max-w-64" disabled={busy} value={u.outletId ?? ""} onChange={(e) => void run(() => api.updateStaff(tenantId, u.id, { outletId: e.target.value || null }))}><option value="">{t("allOutlets")}</option>{outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
          {mine && u.role !== "operator" && <div className="flex items-center justify-between"><span>{t("getsBrief")}</span><Switch on={u.getsBrief} disabled={busy} label={`${u.name}: ${t("getsBrief")}`} onChange={(getsBrief) => void run(() => api.updateStaff(tenantId, u.id, { getsBrief }))} /></div>}
          {mine && u.role === "delegated_manager" && <div className="grid sm:grid-cols-2 sm:gap-x-8">{TOGGLES.map((k) => <div key={k} className="flex items-center justify-between"><span>{t(k)}</span><Switch on={u.toggles[k] === true} disabled={busy} label={`${u.name}: ${t(k)}`} onChange={(v) => void run(() => api.updateStaff(tenantId, u.id, { toggles: { ...u.toggles, [k]: v } }))} /></div>)}</div>}
        </li>); })}</ul>
    </div>
  );
}
