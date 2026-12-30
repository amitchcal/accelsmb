"use client";
import Link from "next/link";
import { useState } from "react";
import { formatPaise, isFinished, mainStep, moneyKey, translate, when, type Locale, type MessageKey, type OrderSummary, type Outlet } from "@accelsmb/core";
import { Note, Switch, api, useAction } from "@/components/client";
import { ordersChanged } from "@/components/order-alarm";
import { usePolled } from "../inbox/list";

export function OrderBoard({ tenantId, initial, outlets, locale }: { tenantId: string; initial: OrderSummary[]; outlets: Outlet[]; locale: Locale }) {
  const t = (k: MessageKey) => translate(locale, k);
  const [load] = useState(() => () => api.orders(tenantId)), [orders, setOrders] = usePolled(initial, load, 5);
  const { busy, note, run } = useAction(locale);
  const open = orders.filter((o) => !isFinished(o.status)), done = orders.filter((o) => isFinished(o.status));
  const card = (o: OrderSummary) => {
    const step = mainStep(o), ring = o.status === "ACKNOWLEDGED", money = moneyKey(o);
    return (
      <li key={o.id} className={`panel grid gap-3 p-4 ${ring ? "border-gold bg-gold-tint" : ""}`}>
        <Link href={`/app/orders/${o.id}`} className="grid gap-1">
          <span className="flex items-baseline justify-between gap-3"><span className="text-xl font-bold tabular-nums">#{o.number} <span className="text-base">{o.name}</span></span><span className="shrink-0 text-sm text-muted">{when(o.createdAt, locale)}</span></span>
          <span className={`font-semibold ${ring ? "text-gold-ink" : o.status === "REJECTED" || o.status === "CANCELLED" ? "text-bad" : "text-brand"}`}>{t(`order_${o.status}`)}</span>
          {o.scheduledFor && !isFinished(o.status) && <span className="font-semibold text-gold-ink">{t("wantedFor")} {when(o.scheduledFor, locale)}</span>}
          <span>{o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</span>
          <span className="text-sm">{formatPaise(o.totalPaise)}{money && <>, <span className={o.refund === "failed" ? "font-semibold text-bad" : ""}>{t(money)}</span></>}. {t(o.fulfilment)}.{outlets.length > 1 && ` ${o.outletName}.`}{o.etaAt && !isFinished(o.status) && ` ${t("expectedBy")} ${when(o.etaAt, locale)}.`}</span>
        </Link>
        {step && <div>{step === "DISPATCHED" ? <Link href={`/app/orders/${o.id}#rider`} className="btn-main w-full sm:w-auto">{t("do_DISPATCHED")}</Link>
          : <button type="button" disabled={busy} className={`${ring ? "btn-main" : "btn-quiet"} w-full sm:w-auto`} onClick={() => void run(async () => { try { await api.moveOrder(tenantId, o.id, { to: step, version: o.version }); } finally { ordersChanged(); setOrders(await api.orders(tenantId)); } })}>{t(`do_${step}` as MessageKey)}</button>}</div>}
      </li>);
  };
  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t("orders")}</h1><Link href="/app/orders/riders" className="btn-quiet">{t("riders")}</Link></div>
      <ul className="panel divide-y divide-line">{outlets.map((o) => <li key={o.id} className="flex items-center justify-between gap-3 py-1 pl-4 pr-2"><span>{outlets.length > 1 && <strong className="block leading-tight">{o.name}</strong>}<span className={o.accepting ? "" : "font-semibold text-bad"}>{t("takingOrders")}</span></span><Switch on={o.accepting} disabled={busy} label={`${o.name}: ${t("takingOrders")}`} onChange={(v) => void run(() => api.setAccepting(tenantId, o.id, v))} /></li>)}</ul>
      {note && <Note note={note} />}
      {open.length ? <ul className="grid gap-3">{open.map(card)}</ul> : <p className="panel p-5 text-muted">{t("noOrders")}</p>}
      {done.length > 0 && <section><h2 className="mb-2 font-bold text-muted">{t("finishedToday")}</h2><ul className="grid gap-3">{done.map(card)}</ul></section>}
    </div>
  );
}
