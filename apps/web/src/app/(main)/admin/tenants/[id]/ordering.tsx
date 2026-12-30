"use client";
import { useState } from "react";
import { rupeesToPaise, type OrderingSettings, type Outlet, type Point } from "@accelsmb/core";
import { Field, Note, Switch, api, useAction } from "@/components/client";
import { PinMap } from "@/components/map";

const KOLKATA = { lat: 22.5726, lng: 88.3639 };
const rupees = (f: FormData, k: string) => rupeesToPaise(Number(f.get(k)));

export function OrderingForm({ id, value: v, usualMinutes, on }: { id: string; value: OrderingSettings; usualMinutes: number; on: boolean }) {
  const { busy, note, run } = useAction(), [cod, setCod] = useState(v.cod), [confirm, setConfirm] = useState(v.codConfirm);
  return (
    <form className="panel grid gap-5 p-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), m = String(f.get("prep")).trim(); void run(() => api.saveOrdering(id, { cod, codConfirm: confirm, codMaxPaise: rupees(f, "max"), minOrderPaise: rupees(f, "min"), prepMinutes: m ? Number(m) : null })); }}>
      <div><h2 className="text-xl font-bold">Ordering</h2><p className="text-muted">{on ? "Customers can order on this client's website." : "Ordering is off. Turn on the Ordering module in Settings to open it to customers."}</p></div>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Smallest order (₹)">{(p) => <input {...p} name="min" type="number" min={0} step="0.01" defaultValue={v.minOrderPaise / 100} required />}</Field>
        <Field label="Largest cash order (₹)">{(p) => <input {...p} name="max" type="number" min={0} step="0.01" defaultValue={v.codMaxPaise / 100} required />}</Field>
        <Field label="Minutes to prepare" hint={`Empty means ${usualMinutes}, the usual for this kind of business.`}>{(p) => <input {...p} name="prep" type="number" min={5} max={600} defaultValue={v.prepMinutes ?? ""} />}</Field>
      </div>
      <div><div className="flex items-center justify-between gap-3"><span>Accept cash on delivery</span><Switch on={cod} label="Accept cash on delivery" onChange={setCod} /></div>
        <div className="flex items-center justify-between gap-3"><span>Customer must confirm a cash order on WhatsApp before the outlet sees it as new</span><Switch on={confirm} disabled={!cod} label="Confirm cash orders on WhatsApp" onChange={setConfirm} /></div></div>
      <div className="flex flex-wrap items-center gap-4"><button className="btn-main" disabled={busy}>Save ordering</button><Note note={note} /></div>
    </form>
  );
}

export function OutletsEditor({ id, outlets }: { id: string; outlets: Outlet[] }) {
  const [editing, setEditing] = useState<string | null>(null), current = outlets.find((o) => o.id === editing);
  return (
    <div className="panel grid gap-4 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Outlets</h2><button type="button" className="btn-main" onClick={() => setEditing("new")}>Add outlet</button></div>
      {editing && <OutletForm key={editing} id={id} outlet={current ?? null} close={() => setEditing(null)} />}
      <ul className="divide-y divide-line">{outlets.map((o) => <li key={o.id} className="flex items-center justify-between gap-3 py-2"><div><p className="font-semibold">{o.name}{o.isHq && <span className="ml-2 text-sm font-normal text-muted">Head office</span>}{!o.isActive && <span className="ml-2 text-sm font-normal text-bad">Closed</span>}</p>
        <p className="text-sm text-muted">{o.lat === null ? "No place on the map yet, so it cannot deliver." : o.zone ? "Delivers inside a drawn area." : o.radiusKm ? `Delivers up to ${o.radiusKm} km.` : "No delivery distance set, so it cannot deliver."}</p></div><button type="button" className="btn-quiet" aria-label={`Edit ${o.name}`} onClick={() => setEditing(o.id)}>Edit</button></li>)}</ul></div>
  );
}
function OutletForm({ id, outlet: o, close }: { id: string; outlet: Outlet | null; close: () => void }) {
  const { busy, note, run } = useAction(), [place, setPlace] = useState<Point | null>(o && o.lat !== null && o.lng !== null ? { lat: o.lat, lng: o.lng } : null), [active, setActive] = useState(o?.isActive ?? true);
  return (
    <form className="grid gap-4 rounded-lg border border-brand p-4" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget), r = String(f.get("radius")).trim();
      const v = { name: f.get("name"), address: f.get("address"), phone: String(f.get("phone")).trim() || null, lat: place?.lat ?? null, lng: place?.lng ?? null, radiusKm: r ? Number(r) : null, zone: o?.zone ?? null, baseFeePaise: rupees(f, "base"), perKmFeePaise: rupees(f, "km"), isActive: active };
      if (await run(() => (o ? api.updateOutlet(id, o.id, v) : api.createOutlet(id, v)))) close();
    }}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Outlet name">{(p) => <input {...p} name="name" defaultValue={o?.name} required minLength={2} autoFocus />}</Field><Field label="Outlet phone">{(p) => <input {...p} name="phone" type="tel" defaultValue={o?.phone ?? ""} />}</Field></div>
      <Field label="Outlet address">{(p) => <input {...p} name="address" defaultValue={o?.address} />}</Field>
      <div className="grid gap-2"><p className="font-semibold">Place on the map</p><p className="text-muted">Move the map until the pin is on the outlet. {place ? `Now at ${place.lat}, ${place.lng}.` : "Not set yet."}</p><PinMap start={place ?? KOLKATA} focus={null} label="Map for placing the outlet. Use the arrow keys to move it." onMove={setPlace} /></div>
      <div className="grid gap-4 sm:grid-cols-3"><Field label="Delivers up to (km)" hint="In a straight line. Empty means no delivery.">{(p) => <input {...p} name="radius" type="number" min={0.1} max={200} step="0.1" defaultValue={o?.radiusKm ?? ""} />}</Field><Field label="Delivery fee (₹)">{(p) => <input {...p} name="base" type="number" min={0} step="0.01" defaultValue={(o?.baseFeePaise ?? 0) / 100} required />}</Field><Field label="Added for each km (₹)">{(p) => <input {...p} name="km" type="number" min={0} step="0.01" defaultValue={(o?.perKmFeePaise ?? 0) / 100} required />}</Field></div>
      <div className="flex items-center justify-between"><span>Open for business</span><Switch on={active} label="Open for business" onChange={setActive} /></div>
      <div className="flex flex-wrap items-center gap-3"><button className="btn-main" disabled={busy}>Save outlet</button><button type="button" className="btn-quiet" onClick={close}>Cancel</button><Note note={note} /></div>
    </form>
  );
}

export function PaymentKeys({ id, keyId }: { id: string; keyId: string | null }) {
  const { busy, note, run } = useAction(), [open, setOpen] = useState(false);
  return (
    <div className="panel grid gap-4 p-5"><div><h2 className="text-xl font-bold">Online payment</h2><p className="text-muted">{keyId ? `Connected to this client's own Razorpay account with ${keyId}. ${keyId.startsWith("rzp_test_") ? "This is a test key, so no real money moves." : "Payments go straight to the client."}` : "Not connected. Payments go to the client's own Razorpay account, never through ours."}</p></div>
      {!open ? <button type="button" className="btn-quiet justify-self-start" onClick={() => setOpen(true)}>{keyId ? "Replace keys" : "Connect Razorpay"}</button>
        : <form className="grid gap-4" autoComplete="off" onSubmit={async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); if (await run(() => api.savePaymentKeys(id, f))) setOpen(false); }}>
          <p>In Razorpay, add a webhook to <code className="break-all font-sans font-semibold">/api/v1/webhooks/razorpay/{id}</code> on this site&apos;s address, with the events payment.captured, order.paid, refund.processed and refund.failed. Set payments to be captured automatically.</p>
          <Field label="Key id">{(p) => <input {...p} name="keyId" required pattern="rzp_(test|live)_[A-Za-z0-9]+" autoCapitalize="none" spellCheck={false} />}</Field>
          <Field label="Key secret" hint="Stored encrypted. It is never shown again.">{(p) => <input {...p} name="keySecret" type="password" autoComplete="new-password" required minLength={10} />}</Field>
          <Field label="Webhook secret">{(p) => <input {...p} name="webhookSecret" type="password" autoComplete="new-password" required minLength={10} />}</Field>
          <div className="flex gap-3"><button className="btn-main" disabled={busy}>Save keys</button><button type="button" className="btn-quiet" onClick={() => setOpen(false)}>Cancel</button></div></form>}
      <Note note={note} /></div>
  );
}
