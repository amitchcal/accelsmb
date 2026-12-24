"use client";
import { MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { errorKey, formatPaise, isFinished, mainStep, moneyKey, nextStatuses, translate, when, type Locale, type MessageKey, type OrderDetail, type OrderStatus, type Rider } from "@accelsmb/core";
import { Field, api } from "@/components/client";
import { ordersChanged } from "@/components/order-alarm";
import { PlacesMap } from "@/components/map";
import { usePolled } from "../../inbox/list";

export function OrderDetails({ tenantId, initial, riders, locale }: { tenantId: string; initial: OrderDetail; riders: Rider[]; locale: Locale }) {
  const t = (k: MessageKey) => translate(locale, k);
  const [load] = useState(() => () => api.order(tenantId, initial.id)), [o, setO] = usePolled(initial, load, 5);
  const [busy, setBusy] = useState(false), [error, setError] = useState<MessageKey | null>(null), [ending, setEnding] = useState<"REJECTED" | "CANCELLED" | null>(null), [swap, setSwap] = useState(false), [copied, setCopied] = useState(false);
  const act = async (work: () => Promise<OrderDetail>) => { setBusy(true); setError(null); try { setO(await work()); return true; } catch (e) { setError(errorKey(e)); void load().then(setO).catch(() => {}); return false; } finally { setBusy(false); ordersChanged(); } };
  const move = (to: OrderStatus, reason = "") => act(() => api.moveOrder(tenantId, o.id, { to, version: o.version, reason }));
  const step = mainStep(o), ends = nextStatuses(o.status, "staff", o.fulfilment).filter((s) => s === "REJECTED" || s === "CANCELLED") as ("REJECTED" | "CANCELLED")[];
  const d = o.delivery, live = !!d && (d.status === "assigned" || d.status === "started"), money = moneyKey(o), line = "flex justify-between gap-4";
  return (
    <div className="grid gap-4">
      <Link href="/app/orders" className="inline-flex min-h-11 items-center justify-self-start font-semibold text-brand">{t("orders")}</Link>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h1 className="text-3xl font-bold tabular-nums">#{o.number}</h1><p role="status" className={`text-xl font-bold ${o.status === "ACKNOWLEDGED" ? "text-gold-ink" : o.status === "REJECTED" || o.status === "CANCELLED" ? "text-bad" : "text-brand"}`}>{t(`order_${o.status}`)}</p></div>
      {o.reason && <p>{o.reason}</p>}
      {o.scheduledFor && <p className="rounded-lg bg-gold-tint p-3 text-lg font-semibold text-gold-ink">{t("wantedFor")} {when(o.scheduledFor, locale)}</p>}
      {o.status === "RX_VERIFICATION" && <Link href="/app/files" className="btn-main min-h-14 text-lg">{t("checkPicture")}</Link>}
      {o.fileId && <a href={`/api/v1/tenants/${tenantId}/files/${o.fileId}`} target="_blank" rel="noreferrer" className="justify-self-start font-semibold text-brand underline">{t("openPicture")}</a>}
      {o.etaAt && !isFinished(o.status) && <p>{t("expectedBy")} <strong>{when(o.etaAt, locale)}</strong></p>}
      <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p>
      {step && step !== "DISPATCHED" && <button type="button" disabled={busy} className={`${o.status === "OUT_FOR_DELIVERY" ? "btn-quiet" : "btn-main"} min-h-14 text-lg`} onClick={() => void move(step)}>{t(`do_${step}` as MessageKey)}</button>}
      {(step === "DISPATCHED" || (o.status === "DISPATCHED" && swap)) && <section id="rider" className="panel grid scroll-mt-6 gap-4 border-brand p-5"><h2 className="text-xl font-bold">{t("chooseRider")}</h2>
        {riders.length ? <ul className="flex flex-wrap gap-2">{riders.map((r) => <li key={r.id}><button type="button" disabled={busy} className="btn-main" onClick={async () => { if (await act(() => api.assignOrder(tenantId, o.id, { riderId: r.id }))) setSwap(false); }}>{r.name}</button></li>)}</ul> : <p>{t("noRiders")} <Link href="/app/orders/riders" className="font-semibold text-brand underline">{t("addRider")}</Link></p>}
        {o.canCourier && <button type="button" disabled={busy} className="btn-quiet justify-self-start" onClick={() => void act(async () => { await api.courier(tenantId, o.id); return load(); })}>{t("bookCourier")}</button>}
        <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold">{t("otherCompany")}</summary>
          <form className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await act(() => api.assignOrder(tenantId, o.id, { company: String(f.get("company")), trackingUrl: String(f.get("url")) }))) setSwap(false); }}><Field label={t("companyName")}>{(p) => <input {...p} name="company" required minLength={2} maxLength={60} />}</Field><Field label={t("trackingLink")}>{(p) => <input {...p} name="url" type="url" pattern="https://.*" />}</Field><button disabled={busy} className="btn-quiet justify-self-start">{t("do_DISPATCHED")}</button></form></details></section>}
      {d && live && <section className="panel grid gap-3 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{d.rider}</h2>{d.phone && <a href={`tel:${d.phone}`} className="btn-quiet"><Phone size={18} aria-hidden />{t("call")}</a>}</div>
        {d.link && <div className="flex flex-wrap gap-3"><a className="btn-main" target="_blank" rel="noreferrer" href={`https://wa.me/${d.phone!.slice(1)}?text=${encodeURIComponent(`#${o.number}: ${d.link}`)}`}>{t("sendRiderLink")}</a><button type="button" className="btn-quiet" onClick={() => void navigator.clipboard?.writeText(d.link!).then(() => setCopied(true)).catch(() => {})}>{t(copied ? "copied" : "copyLink")}</button></div>}
        {d.trackingUrl && <a href={d.trackingUrl} target="_blank" rel="noreferrer" className="font-semibold text-brand underline">{d.trackingUrl}</a>}
        {d.place && <><PlacesMap rider={d.place} home={o.place} outlet={null} label={t("riderMap")} />{d.placeAt && <p className="text-sm text-muted">{when(d.placeAt, locale)}</p>}</>}
        {o.status === "DISPATCHED" && !swap && <button type="button" className="min-h-11 justify-self-start font-semibold text-brand underline" onClick={() => setSwap(true)}>{t("changeRider")}</button>}</section>}
      <section className="panel grid gap-2 p-5"><ul className="grid gap-1 text-lg">{o.items.map((i) => <li key={i.id} className={line}><span><strong className="tabular-nums">{i.qty}</strong> × {i.name}</span><span className="tabular-nums">{formatPaise(i.qty * i.pricePaise)}</span></li>)}</ul>
        {o.discountPaise > 0 && <p className={line}><span>{t("discount")}</span><span className="tabular-nums">−{formatPaise(o.discountPaise)}</span></p>}
        {o.feePaise > 0 && <p className={line}><span>{t("deliveryFee")}</span><span className="tabular-nums">{formatPaise(o.feePaise)}</span></p>}
        <p className={`${line} border-t border-line pt-2 text-xl font-bold`}><span>{t("total")}</span><span className="tabular-nums">{formatPaise(o.totalPaise)}</span></p>{money && <p className={`font-semibold ${o.refund === "failed" ? "text-bad" : ""}`}>{t(money)}</p>}
        {o.note && <p className="rounded-lg bg-gold-tint p-3 font-semibold text-gold-ink">{o.note}</p>}</section>
      <section className="panel grid gap-3 p-5"><h2 className="text-xl font-bold">{o.leadId ? <Link href={`/app/customers/${o.leadId}`} className="underline underline-offset-4">{o.name}</Link> : o.name}</h2><p>{t(o.fulfilment)}, {o.outletName}</p>{o.address && <p className="whitespace-pre-line">{o.address}</p>}
        <div className="flex flex-wrap gap-3"><a href={`tel:${o.phone}`} className="btn-quiet"><Phone size={18} aria-hidden />{o.phone}</a>{o.place && <a href={`https://www.google.com/maps/search/?api=1&query=${o.place.lat},${o.place.lng}`} target="_blank" rel="noreferrer" className="btn-quiet"><MapPin size={18} aria-hidden />{t("openMap")}</a>}</div></section>
      {d?.hasPhoto && <figure className="panel p-5"><figcaption className="mb-2 font-bold">{t("deliveryPhoto")}</figcaption>
        {/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */}
        <img src={`/api/v1/tenants/${tenantId}/orders/${o.id}/photo`} alt={t("deliveryPhoto")} className="max-h-96 rounded-lg" /></figure>}
      <section className="panel p-5"><h2 className="mb-2 text-xl font-bold">{t("history")}</h2><ol className="grid gap-1">{o.events.map((e, i) => <li key={i} className={line}><span>{t(`order_${e.status}` as MessageKey)}{!["system", "customer", "rider", "staff"].includes(e.by) && <span className="text-muted">, {e.by}</span>}</span><span className="shrink-0 text-muted">{when(e.at, locale)}</span></li>)}</ol></section>
      {ending ? <form className="panel grid gap-3 border-bad p-5" onSubmit={async (e) => { e.preventDefault(); if (await move(ending, String(new FormData(e.currentTarget).get("reason")).trim())) setEnding(null); }}><Field label={t("reasonAsk")}>{(p) => <input {...p} name="reason" required maxLength={300} autoFocus />}</Field><div className="flex gap-3"><button disabled={busy} className="btn bg-bad text-white">{t(`do_${ending}`)}</button><button type="button" className="btn-quiet" onClick={() => setEnding(null)}>{t("back")}</button></div></form>
        : ends.length > 0 && <div className="flex flex-wrap gap-3">{(ends.includes("REJECTED") ? ["REJECTED" as const] : ends).map((s) => <button key={s} type="button" className="btn text-bad underline underline-offset-4" onClick={() => setEnding(s)}>{t(`do_${s}`)}</button>)}</div>}
    </div>
  );
}
