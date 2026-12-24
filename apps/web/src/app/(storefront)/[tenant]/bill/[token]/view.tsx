"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { customerText, dayText, formatPaise, istDay, type BillView, type CustomerKey, type Locale } from "@accelsmb/core";
import { SiteHeader, api, openPayment, why } from "../../kit";
export function BillPage({ siteId, name, base, color, locale, token, initial }: { siteId: string; name: string; base: string; color: string; locale: Locale; token: string; initial: BillView }) {
  const t = (k: CustomerKey) => customerText(locale, k), [b, setB] = useState(initial), [busy, setBusy] = useState(false), [error, setError] = useState<CustomerKey | null>(null), [practice, setPractice] = useState(false), [checking, setChecking] = useState(false);
  useEffect(() => { if (!checking || b.status === "paid") return; const timer = setInterval(() => void api.bill(siteId, token).then(setB).catch(() => {}), 4000); return () => clearInterval(timer); }, [b.status, checking, siteId, token]);
  const act = async (work: () => Promise<BillView | void>, bad: CustomerKey) => { setBusy(true); setError(null); try { const next = await work(); if (next) setB(next); } catch (e) { setError(why(e) === "failed" ? bad : why(e)); void api.bill(siteId, token).then(setB).catch(() => {}); } finally { setBusy(false); } };
  const pay = () => act(async () => {
    const p = await api.payBill(siteId, token);
    if (p.provider === "practice") return setPractice(true);
    await openPayment(p, name, color, (r) => { setChecking(true); void api.billPaid(siteId, { token, orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }).then(setB).catch(() => {}); });
  }, "payFailed");
  const line = "flex items-end gap-2", invoice = b.kind === "invoice";
  return (
    <><SiteHeader name={name} base={base} /><main className="mx-auto grid min-h-[60dvh] max-w-3xl content-start gap-7 px-5 py-8 text-lg sm:px-8">
      <div><h1 className="sign-type text-4xl sm:text-5xl">{t(b.kind)} <span className="tabular-nums">{b.number}</span></h1><p role="status" className="mt-2 text-xl font-semibold">{t(`b_${b.status}`)}</p></div>
      <div className="grid gap-4 sm:grid-cols-2"><address className="not-italic"><strong className="block">{b.business.name}</strong>{b.business.address}{b.business.phone && <a href={`tel:${b.business.phone}`} className="block underline underline-offset-4">{b.business.phone}</a>}</address>
        <p>{b.name && <span className="block">{t("billFor")} <strong>{b.name}</strong></span>}<span className="block">{dayText(istDay(new Date(b.createdAt)), locale)}</span>{b.validUntil && b.status === "sent" && <span className="block">{t("validUntil")} {dayText(b.validUntil, locale)}</span>}{b.dueOn && b.status === "sent" && <span className="block">{t("payBy")} {dayText(b.dueOn, locale)}</span>}</p></div>
      <section><h2 className="mb-2 text-2xl font-bold">{b.title}</h2><ul className="grid gap-1">{b.lines.map((l, i) => <li key={i} className={line}><span><span className="tabular-nums">{l.qty}</span> × {l.name}</span><span className="leader" aria-hidden /><span className="tabular-nums">{formatPaise(l.qty * l.pricePaise)}</span></li>)}
        {b.discountPaise > 0 && <li className={line}><span>{t("discount")}</span><span className="leader" aria-hidden /><span className="tabular-nums">−{formatPaise(b.discountPaise)}</span></li>}
        <li className={`${line} text-2xl font-bold`}><span>{t("total")}</span><span className="leader" aria-hidden /><span className="tabular-nums">{formatPaise(b.totalPaise)}</span></li></ul>{b.note && <p className="mt-3 whitespace-pre-line">{b.note}</p>}</section>
      <p role="alert" className="font-semibold text-bad empty:hidden">{error && t(error)}</p>
      <div className="no-print grid justify-items-start gap-3">
        {b.canAnswer && <div className="flex flex-wrap gap-3"><button type="button" disabled={busy} className="shop-btn on-shop disabled:opacity-60" onClick={() => void act(() => api.answerBill(siteId, token, true), "failed")}>{t("acceptEstimate")}</button><button type="button" disabled={busy} className="shop-btn border-2 border-ink" onClick={() => void act(() => api.answerBill(siteId, token, false), "failed")}>{t("declineEstimate")}</button></div>}
        {b.invoice && <Link href={`${base}/bill/${b.invoice}`} className="shop-btn on-shop">{t("openInvoice")}</Link>}
        {invoice && b.status === "sent" && (checking ? <p>{t("payChecking")}</p> : practice ? <div className="grid justify-items-start gap-3 rounded-lg border-2 border-dashed border-ink p-4"><p className="font-semibold">{t("practicePay")}</p><button type="button" disabled={busy} className="shop-btn on-shop disabled:opacity-60" onClick={() => void act(() => api.practicePayBill(siteId, token), "payFailed")}>{t("payNow")} <span className="tabular-nums">{formatPaise(b.totalPaise)}</span></button></div>
          : b.canPay ? <button type="button" disabled={busy} className="shop-btn on-shop disabled:opacity-60" onClick={() => void pay()}>{t("payNow")} <span className="tabular-nums">{formatPaise(b.totalPaise)}</span></button> : <p>{t("payAtShop")}</p>)}
        <button type="button" onClick={() => window.print()} className="btn border-2 border-ink">{t("receipt")}</button></div>
    </main></>
  );
}
