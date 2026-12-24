"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { LEAD_STAGES, formatPaise, translate, when, type LeadDetail, type LeadStage, type Locale, type MessageKey } from "@accelsmb/core";
import { Field, Note, api, useAction } from "@/components/client";
import { ChatRows } from "../../inbox/list";

export function CustomerView({ tenantId, lead: l, locale, canAskReview, children }: { tenantId: string; lead: LeadDetail; locale: Locale; canAskReview: boolean; children: ReactNode }) {
  const t = (k: MessageKey) => translate(locale, k);
  const { busy, note, run } = useAction(locale), review = useAction(locale);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Link href="/app/customers" className="btn-quiet">{t("back")}</Link><div className="min-w-0 flex-1"><h1 className="truncate text-2xl font-bold">{l.name || l.phone}</h1>{l.phone && <a href={`tel:${l.phone}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline">{l.phone}</a>}</div></div>
      {l.optedOut && <p className="panel border-gold bg-gold-tint p-4 font-semibold text-gold-ink">{t("optedOut")}</p>}
      <form key={`${l.name}|${l.stage}|${l.notes}`} className="panel grid gap-4 p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(() => api.updateLead(tenantId, l.id, { name: String(f.get("name")), stage: f.get("stage") as LeadStage, notes: String(f.get("notes")) })); }}>
        <Field label={t("name")}>{(p) => <input {...p} name="name" defaultValue={l.name} maxLength={120} />}</Field>
        <Field label={t("stage")}>{(p) => <select {...p} name="stage" defaultValue={l.stage}>{LEAD_STAGES.map((s) => <option key={s} value={s}>{t(`stage_${s}`)}</option>)}</select>}</Field>
        <div className="sm:col-span-2"><Field label={t("notes")}>{(p) => <textarea {...p} name="notes" rows={3} maxLength={4000} defaultValue={l.notes} />}</Field></div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button className="btn-main" disabled={busy}>{t("save")}</button><Note note={note} /></div>
      </form>
      {l.chats.length > 0 && <section><h2 className="mb-2 text-xl font-bold">{t("chats")}</h2><ChatRows chats={l.chats} locale={locale} /></section>}
      {l.calls.length > 0 && <section><h2 className="mb-2 text-xl font-bold">{t("calls")}</h2><ul className="panel divide-y divide-line">{l.calls.map((c) => (
        <li key={c.id} className="grid gap-1 p-4"><p className="flex flex-wrap justify-between gap-x-3"><strong className={c.outcome === "missed" ? "text-bad" : ""}>{t(c.outcome === "missed" ? "callMissed" : "callAnswered")}</strong><span className="text-muted">{when(c.createdAt, locale)}{c.durationSeconds > 0 && `, ${Math.floor(c.durationSeconds / 60)}:${String(c.durationSeconds % 60).padStart(2, "0")}`}</span></p>
          {c.recovered && <p>{t("callRecovered")}</p>}{c.summary && <p>{c.summary}</p>}{c.transcript && <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand">{t("transcript")}</summary><p className="whitespace-pre-line">{c.transcript}</p></details>}</li>))}</ul></section>}
      {l.orders.length > 0 && <section><h2 className="mb-2 text-xl font-bold">{t("orders")}</h2><ul className="panel divide-y divide-line">{l.orders.map((o) => <li key={o.id} className="flex justify-between gap-3 p-4"><span>#{o.orderNumber}, {when(o.createdAt, locale)}</span><strong className="tabular-nums">{formatPaise(o.totalPaise)}</strong></li>)}</ul></section>}
      {l.followups.length > 0 && <section><h2 className="mb-2 text-xl font-bold">{t("followups")}</h2><ul className="panel divide-y divide-line">{l.followups.map((f) => <li key={f.step} className="flex justify-between gap-3 p-4"><span>{when(f.dueAt, locale)}</span><strong>{t(f.status === "scheduled" ? "followupScheduled" : f.status === "sent" ? "followupSent" : "followupCancelled")}</strong></li>)}</ul></section>}
      <section className="grid gap-2"><h2 className="text-xl font-bold">{t("reviews")}</h2>
        {l.reviews.length > 0 && <ul className="panel divide-y divide-line">{l.reviews.map((r) => <li key={r.id} className="p-4"><p className="flex justify-between gap-3"><strong>{r.rating ? `${r.rating} / 5` : t("reviewAsked")}</strong><span className="text-muted">{when(r.createdAt, locale)}</span></p>{r.comment && <p>{r.comment}</p>}</li>)}</ul>}
        {canAskReview && <div className="flex flex-wrap items-center gap-3"><button type="button" className="btn-quiet" disabled={review.busy} onClick={() => void review.run(() => api.askReview(tenantId, l.id), t("reviewAsked"))}>{t("askReview")}</button><Note note={review.note} /></div>}</section>
      {children}
    </div>
  );
}
