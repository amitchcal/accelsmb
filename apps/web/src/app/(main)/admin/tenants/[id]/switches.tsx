"use client";
import { useState } from "react";
import { SWITCH_GROUPS, SWITCH_KEYS, SWITCH_NEEDS, isModule, translate, type SwitchKey, type SwitchesView } from "@accelsmb/core";
import { Note, Switch, api, useAction } from "@/components/client";

/** Every feature this client can have, in one place (OWN-03). Each switch is saved at once. */
export function SwitchBoard({ id, view }: { id: string; view: SwitchesView }) {
  const { busy, note, run } = useAction(), [only, setOnly] = useState<"all" | "on" | "asked">("all"), name = (k: SwitchKey) => translate("en", `sw_${k}`);
  const save = (change: Partial<Record<SwitchKey, boolean>>, done?: string) => run(() => { const e = Object.entries(change) as [SwitchKey, boolean][]; return api.updateTenant(id, { modules: Object.fromEntries(e.filter(([k]) => isModule(k))), features: Object.fromEntries(e.filter(([k]) => !isModule(k))) }); }, done);
  const odd = SWITCH_KEYS.filter((k) => view.set.includes(k) !== view.usual.includes(k));
  return (
    <div className="panel grid gap-5 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Features</h2><p className="font-semibold tabular-nums">{view.on.length} of {SWITCH_KEYS.length - view.closed.length} on</p></div>
      <p className="text-muted">Switch on only what this business needs. What is off disappears from the client&apos;s screens and website, and the server refuses it. Nothing already saved is deleted.</p>
      <div className="flex flex-wrap gap-2">{([["all", "All"], ["on", "On"], ["asked", `Asked for (${view.asked.length})`]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={only === k} className={only === k ? "btn-main" : "btn-quiet"} onClick={() => setOnly(k)}>{l}</button>)}
        <button type="button" className="btn-quiet" disabled={busy || !odd.length} onClick={() => { if (confirm(`Go back to the usual features for this kind of business? This changes ${odd.length}: ${odd.map(name).join(", ")}.`)) void save(Object.fromEntries(odd.map((k) => [k, view.usual.includes(k)])), "Back to the usual features"); }}>Use the usual set</button></div>
      <Note note={note} />
      {SWITCH_GROUPS.map((g) => { const keys = g.keys.filter((k) => !view.closed.includes(k)).filter((k) => only === "all" || (only === "on" ? view.on : view.asked).includes(k)); return keys.length > 0 && (
        <fieldset key={g.id}><legend className="text-lg font-bold">{translate("en", `swg_${g.id}`)}</legend><ul className="divide-y divide-line">{keys.map((k) => { const set = view.set.includes(k), needs = SWITCH_NEEDS[k]; return (
          <li key={k} className="flex items-center justify-between gap-4 py-2"><div className="min-w-0"><p className="font-semibold">{name(k)}{view.asked.includes(k) && <span className="ml-2 rounded-md bg-gold-tint px-2 py-0.5 text-sm text-gold-ink">Asked for</span>}</p><p className="text-sm text-muted">{translate("en", `swh_${k}`)}</p>{set && !view.on.includes(k) && needs && <p className="text-sm font-semibold text-gold-ink">Waits for: {name(needs)}</p>}</div>
            <Switch on={set} disabled={busy} label={name(k)} onChange={(on) => void save({ [k]: on })} /></li>); })}</ul></fieldset>); })}
      {view.changes.length > 0 && <details><summary className="min-h-8 cursor-pointer font-semibold">Latest changes</summary><ul className="mt-2 grid gap-1">{view.changes.map((c, i) => <li key={i}>{new Date(c.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}: {name(c.key)} switched {c.on ? "on" : "off"}{c.by && ` by ${c.by}`}</li>)}</ul></details>}
    </div>
  );
}
