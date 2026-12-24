"use client";
import { Phone } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createApi, customerText, formatPaise, isFinished, when, type CustomerKey, type Locale, type OrderStatus, type TrackedOrder } from "@accelsmb/core";
import { PlacesMap } from "@/components/map";
const api = createApi({ baseUrl: "" });

type Paid = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type Razorpay = new (o: object) => { open: () => void };
/** Razorpay's own script, loaded only when somebody pays. Card and UPI details never touch our pages. */
const razorpay = () => new Promise<Razorpay>((done, fail) => {
  const w = window as unknown as { Razorpay?: Razorpay };
  if (w.Razorpay) return done(w.Razorpay);
  const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js";
  s.onload = () => (w.Razorpay ? done(w.Razorpay) : fail(new Error("missing"))); s.onerror = () => { s.remove(); fail(new Error("blocked")); };
  document.head.append(s);
});
type Step = Extract<OrderStatus, "ACKNOWLEDGED" | "ACCEPTED" | "PACKING" | "OUT_FOR_DELIVERY" | "READY_FOR_DISPATCH" | "DELIVERED">;
const PATH: { delivery: Step[]; pickup: Step[] } = { delivery: ["ACKNOWLEDGED", "ACCEPTED", "PACKING", "OUT_FOR_DELIVERY", "DELIVERED"], pickup: ["ACKNOWLEDGED", "ACCEPTED", "PACKING", "READY_FOR_DISPATCH", "DELIVERED"] };
const RANK: Record<string, number> = { ACKNOWLEDGED: 0, ACCEPTED: 1, PACKING: 2, READY_FOR_DISPATCH: 2, DISPATCHED: 2, OUT_FOR_DELIVERY: 3, DELIVERED: 5 };

export function OrderView({ siteId, name, base, color, locale, token, initial, code, payNow }: { siteId: string; name: string; base: string; color: string; locale: Locale; token: string; initial: TrackedOrder; code: string | null; payNow: boolean }) {
  const t = (k: CustomerKey) => customerText(locale, k);
  const [o, setO] = useState(initial), [busy, setBusy] = useState(false), [error, setError] = useState<CustomerKey | null>(null), [practice, setPractice] = useState(false), [checking, setChecking] = useState(false), [sure, setSure] = useState(false);
  const opened = useRef(false), over = isFinished(o.status) && o.refund !== "due";
  useEffect(() => {
    if (over) return;
    const timer = setInterval(() => { if (!document.hidden) void api.track(siteId, token).then(setO).catch(() => {}); }, 5000);
    return () => clearInterval(timer);
  }, [over, siteId, token]);
  const act = async (work: () => Promise<TrackedOrder>, bad: CustomerKey = "failed") => { setBusy(true); setError(null); try { setO(await work()); } catch { setError(bad); void api.track(siteId, token).then(setO).catch(() => {}); } finally { setBusy(false); } };
  const pay = useCallback(async () => {
    setBusy(true); setError(null);
    try {
      const p = await api.payOrder(siteId, token);
      if (p.provider === "practice") { setPractice(true); return; }
      const Window = await razorpay();
      new Window({ key: p.keyId, order_id: p.orderId, amount: p.amountPaise, currency: "INR", name, theme: { color },
        handler: (r: Paid) => { setChecking(true); void api.orderPaid(siteId, { token, orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }).then(setO).catch(() => {}); } }).open();
    } catch { setError("payFailed"); } finally { setBusy(false); }
  }, [color, name, siteId, token]);
  useEffect(() => { if (payNow && !opened.current && initial.status === "PLACED") { opened.current = true; window.history.replaceState(null, "", window.location.pathname); void pay(); } }, [initial.status, pay, payNow]);

  const rank = o.fulfilment === "pickup" && o.status === "READY_FOR_DISPATCH" ? 3 : RANK[o.status], stopped = o.status === "CANCELLED" || o.status === "REJECTED";
  // "Ready" means "come and collect" only when the customer collects it.
  const headline: CustomerKey = o.status === "READY_FOR_DISPATCH" && o.fulfilment === "delivery" ? "cs_PACKING" : `cs_${o.status}`;
  const line = "flex items-end gap-2";
  return (
    <>
      <header className="on-shop px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8"><div className="mx-auto max-w-3xl"><Link href={base || "/"} className="sign-type inline-flex min-h-11 items-center text-3xl">{name}</Link></div></header>
      <main className="mx-auto grid min-h-[70dvh] max-w-3xl content-start gap-8 px-5 py-8 sm:px-8">
        <div><p className="text-lg tabular-nums">{t("orderNumber")} {o.number}</p><div role="status"><h1 className="sign-type text-4xl sm:text-5xl">{t(headline)}</h1></div>
          {o.etaAt && !over && !stopped && <p className="mt-3 text-2xl">{t("expectedAt")} <strong className="tabular-nums">{when(o.etaAt, locale)}</strong></p>}
          {o.reason && stopped && <p className="mt-3 text-lg">{o.reason}</p>}
          {o.refund && <p className="mt-3 text-lg font-semibold">{t(`refund_${o.refund}`)}</p>}</div>
        {o.status === "PLACED" && <section className="no-print grid justify-items-start gap-3 text-lg">
          <p>{t(checking ? "payChecking" : "payHelp")}</p>
          {practice ? <div className="grid justify-items-start gap-3 rounded-lg border-2 border-dashed border-ink p-4"><p className="font-semibold">{t("practicePay")}</p><button type="button" disabled={busy} className="shop-btn on-shop disabled:opacity-60" onClick={() => void act(() => api.practicePay(siteId, token), "payFailed")}>{t("payNow")} <span className="tabular-nums">{formatPaise(o.totalPaise)}</span></button></div>
            : !checking && <button type="button" disabled={busy} className="shop-btn on-shop disabled:opacity-60" onClick={() => void pay()}>{t("payNow")} <span className="tabular-nums">{formatPaise(o.totalPaise)}</span></button>}</section>}
        {o.status === "COD_CONFIRM" && (code ? <button type="button" disabled={busy} className="shop-btn on-shop no-print justify-self-start disabled:opacity-60" onClick={() => void act(() => api.confirmOrder(siteId, token, code))}>{t("confirmOrder")}</button> : <p className="max-w-prose text-lg">{t("codHelp")}</p>)}
        {rank !== undefined && <ol className="no-print grid gap-0">{PATH[o.fulfilment].map((s, i) => { const done = i < rank || o.status === "DELIVERED", now = i === rank && !done; return (
          <li key={s} aria-current={now ? "step" : undefined} className="grid grid-cols-[1.5rem_1fr] gap-x-3"><span aria-hidden className="flex flex-col items-center"><span className={`mt-1.5 size-4 shrink-0 rounded-full border-2 border-[var(--shop)] ${done || now ? "bg-[var(--shop)]" : ""}`} />{i < 4 && <span className={`w-0.5 flex-1 ${done ? "bg-[var(--shop)]" : "bg-line"} -mb-1.5`} />}</span><span className={`pb-4 text-lg ${now ? "font-bold" : done ? "" : "text-muted"}`}>{t(`st_${s}`)}</span></li>); })}</ol>}
        {o.rider && <section className="no-print grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-lg">{t("yourRider")} <strong>{o.rider.name}</strong></p>{o.rider.phone && <a href={`tel:${o.rider.phone}`} className="shop-btn border-2 border-ink"><Phone size={20} aria-hidden />{t("call")}</a>}{o.rider.trackingUrl && <a href={o.rider.trackingUrl} rel="noreferrer" className="shop-btn border-2 border-ink">{t("followRider")}</a>}</div>
          {o.rider.place && <PlacesMap rider={o.rider.place} home={o.place} outlet={o.outlet.place} label={t("riderMap")} />}
          {o.rider.code && <div><p className="text-lg">{t("riderCode")} <strong className="ml-2 text-4xl tabular-nums tracking-widest">{o.rider.code}</strong></p><p>{t("riderCodeHelp")}</p></div>}</section>}
        <section><ul className="grid gap-1 text-lg">{o.lines.map((l) => <li key={l.id} className={line}><span><span className="tabular-nums">{l.qty}</span> × {l.name}</span><span className="leader" aria-hidden /><span className="tabular-nums">{formatPaise(l.qty * l.pricePaise)}</span></li>)}
          {o.feePaise > 0 && <li className={line}><span>{t("deliveryFee")}</span><span className="leader" aria-hidden /><span className="tabular-nums">{formatPaise(o.feePaise)}</span></li>}
          <li className={`${line} text-2xl font-bold`}><span>{t("total")}</span><span className="leader" aria-hidden /><span className="tabular-nums">{formatPaise(o.totalPaise)}</span></li></ul>
          <p className="mt-2 text-lg">{o.paymentStatus === "paid" ? t("paid") : o.paymentMode === "cod" && !stopped ? t("toPay") : null}</p>
          <p className="mt-2 text-muted">{when(o.createdAt, locale)}</p></section>
        <address className="text-lg not-italic"><strong className="block">{o.outlet.name}</strong>{o.outlet.address}{o.outlet.phone && <a href={`tel:${o.outlet.phone}`} className="flex min-h-11 items-center font-semibold underline underline-offset-4">{o.outlet.phone}</a>}</address>
        <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p>
        <div className="no-print flex flex-wrap gap-3">
          {o.paymentStatus === "paid" && <button type="button" onClick={() => window.print()} className="btn border-2 border-ink">{t("receipt")}</button>}
          {o.canCancel && (sure ? <><p className="flex min-h-11 items-center font-semibold">{t("cancelSure")}</p><button type="button" disabled={busy} className="btn bg-bad text-white" onClick={() => { setSure(false); void act(() => api.cancelOrder(siteId, token)); }}>{t("cancelOrder")}</button><button type="button" className="btn border-2 border-ink" onClick={() => setSure(false)}>{t("keepOrder")}</button></> : <button type="button" disabled={busy} className="btn text-bad underline underline-offset-4" onClick={() => setSure(true)}>{t("cancelOrder")}</button>)}</div>
      </main>
    </>
  );
}
