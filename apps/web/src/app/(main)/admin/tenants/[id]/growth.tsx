"use client";
import { useState } from "react";
import { rupeesToPaise, type Connection, type GrowthSettings } from "@accelsmb/core";
import { Field, Note, Switch, api, useAction } from "@/components/client";
export function GrowthForm({ id, value: v, catering }: { id: string; value: GrowthSettings; catering: boolean }) {
  const { busy, note, run } = useAction(), [on, setOn] = useState({ winback: v.winback, autoPost: v.autoPost, draftReplies: v.draftReplies, leadCallback: v.leadCallback });
  const n = (label: string, name: string, value: number, hint?: string, max?: number, step = "1") => <Field label={label} hint={hint}>{(p) => <input {...p} name={name} type="number" min={0} max={max} step={step} defaultValue={value} required />}</Field>;
  const s = (label: string, k: keyof typeof on) => <div className="flex items-center justify-between gap-3"><span>{label}</span><Switch on={on[k]} label={label} onChange={(x) => setOn({ ...on, [k]: x })} /></div>;
  return (
    <form className="panel grid gap-6 p-5" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget), g = (k: string) => Number(f.get(k)), r = (k: string) => rupeesToPaise(g(k));
      void run(() => api.saveGrowth(id, { ...v, ...on, pointsPer100: g("per100"), pointValuePaise: r("worth"), minRedeem: g("min"), referralPoints: g("friend"), welcomePercent: g("welcome"), welcomeMaxPaise: r("welcomeMax"), winbackPercent: g("winback"), apologyPaise: r("sorry"), commissionPercent: g("commission"), absentDays: g("absent"), ...(catering ? { cateringPerPlatePaise: r("plate") } : {}) }));
    }}><div><h2 className="text-xl font-bold">Rewards and automatic messages</h2><p className="text-muted">Offers go only to people who agreed to WhatsApp offers, between 9 in the morning and 9 at night, and at most one a day.</p></div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{n("Points for each ₹100 spent", "per100", v.pointsPer100, "0 turns points off.", 100)}{n("One point is worth (₹)", "worth", v.pointValuePaise / 100, undefined, 10, "0.01")}{n("Fewest points to use", "min", v.minRedeem, undefined, 10000)}{n("Points for bringing a friend", "friend", v.referralPoints, "Given after the friend's first paid order.", 10000)}{n("Club welcome discount (%)", "welcome", v.welcomePercent, "0 means no welcome code.", 100)}{n("Welcome discount at most (₹)", "welcomeMax", v.welcomeMaxPaise / 100, undefined, undefined, "0.01")}
        {n("Come-back discount (%)", "winback", v.winbackPercent, "Used in the messages after 30, 60 and 90 days.", 100)}{n("Apology credit (₹)", "sorry", v.apologyPaise / 100, "Sent by the owner after a complaint.", undefined, "0.01")}{n("Delivery app commission (%)", "commission", v.commissionPercent, "Used to work out the money saved by direct orders.", 60, "0.1")}{n("Days away before a check-in", "absent", v.absentDays, "For members, 3 to 60.", 60)}{catering && n("Catering price per plate (₹)", "plate", v.cateringPerPlatePaise / 100, "0 means a person prices each enquiry.", undefined, "0.01")}</div>
      <div>{s("Write to customers who have stayed away 30, 60 and 90 days", "winback")}{s("Prepare a Google post each week for a person to publish", "autoPost")}{s("Let AI draft answers to Google reviews for a person to send", "draftReplies")}{s("AI calls a new lead back when they agreed to a call", "leadCallback")}</div>
      <div className="flex flex-wrap items-center gap-4"><button className="btn-main" disabled={busy}>Save rewards</button><Note note={note} /></div></form>
  );
}
const KINDS = {
  meta_page: { name: "Facebook lead forms", id: "Facebook page id", secret: "Page access token" }, instagram: { name: "Instagram messages", id: "Instagram account id", secret: "Access token" }, borzo: { name: "Borzo couriers", id: null, secret: "API token", callback: "Callback secret" },
  petpooja: { name: "Petpooja till", id: "Restaurant id in Petpooja", secret: null }, posist: { name: "Posist till", id: "Outlet id in Posist", secret: null },
} as const;
type Kind = keyof typeof KINDS;
export function ConnectionsForm({ id, list }: { id: string; list: Connection[] }) {
  const { busy, note, run } = useAction(), [kind, setKind] = useState<Kind | "">(""), k = kind ? KINDS[kind] : null, hidden = { type: "password", autoComplete: "new-password" };
  return (
    <div className="panel grid gap-4 p-5"><div><h2 className="text-xl font-bold">Accounts at other companies</h2><p className="text-muted">Each belongs to the client. Keys are stored encrypted and never shown again. Google is connected from the client&apos;s Google page.</p></div>
      {list.length > 0 && <ul className="divide-y divide-line">{list.map((c) => <li key={c.provider} className="flex flex-wrap justify-between gap-3 py-2"><span className="font-semibold">{KINDS[c.provider as Kind]?.name ?? "Google Business Profile"}</span><span className={c.error ? "text-bad" : "text-muted"}>{c.error ?? c.externalId ?? c.status}</span></li>)}</ul>}
      <form key={kind} className="grid gap-4 sm:grid-cols-2" autoComplete="off" onSubmit={async (e) => { e.preventDefault(); if (!kind) return; const f = new FormData(e.currentTarget); if (await run(() => api.saveConnection(id, { provider: kind, externalId: f.get("ext") ?? "", ...(f.get("secret") ? { secret: f.get("secret") } : {}), ...(f.get("callback") ? { callbackSecret: f.get("callback") } : {}) }))) setKind(""); }}>
        <Field label="Connect">{(p) => <select {...p} value={kind} onChange={(e) => setKind(e.target.value as Kind)}><option value="">Choose a company</option>{Object.entries(KINDS).map(([x, y]) => <option key={x} value={x}>{y.name}</option>)}</select>}</Field>
        {k?.id && <Field label={k.id}>{(p) => <input {...p} name="ext" required maxLength={120} autoCapitalize="none" />}</Field>}{k?.secret && <Field label={k.secret}>{(p) => <input {...p} {...hidden} name="secret" maxLength={500} required />}</Field>}{k && "callback" in k && <Field label={k.callback}>{(p) => <input {...p} {...hidden} name="callback" maxLength={500} />}</Field>}
        {k && <button className="btn-main justify-self-start self-end" disabled={busy}>Save connection</button>}</form><Note note={note} /></div>
  );
}
