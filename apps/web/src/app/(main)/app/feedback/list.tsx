"use client";
import Link from "next/link";
import { translate, when, type Feedback, type Locale, type MessageKey } from "@accelsmb/core";
import { Note, api, useAction } from "@/components/client";
export function FeedbackList({ tenantId, items, locale }: { tenantId: string; items: Feedback[]; locale: Locale }) {
  const t = (k: MessageKey) => translate(locale, k);
  const { busy, note, run } = useAction(locale);
  return (
    <div className="grid gap-4"><h1 className="text-2xl font-bold">{t("feedback")}</h1><Note note={note} />
      {items.length === 0 ? <p className="panel p-5 text-muted">{t("noFeedback")}</p> : <ul className="grid gap-3">{items.map((f) => (
        <li key={f.id} className={`panel grid gap-2 p-4 ${f.ticket === "open" ? "border-bad bg-bad-tint" : ""}`}>
          <p className="flex flex-wrap justify-between gap-x-3"><strong className="text-lg">{f.rating} / 5</strong><span className="text-muted">{when(f.ratedAt, locale)}</span></p>
          {f.escalated && f.ticket === "open" && <p className="font-semibold text-bad">{t("escalated")}</p>}
          {f.comment && <p className="whitespace-pre-line">{f.comment}</p>}
          {(f.outletName || f.orderId) && <p className="text-muted">{f.outletName} {f.orderId && <Link href={`/app/orders/${f.orderId}`} className="font-semibold text-brand underline">{t("orders")}</Link>}</p>}
          {f.apologyCode ? <p>{t("apologySent")}: <strong>{f.apologyCode}</strong></p> : f.ticket && f.leadId && <button type="button" className="btn-quiet justify-self-start" disabled={busy} onClick={() => void run(() => api.apologise(tenantId, f.id), t("apologySent"))}>{t("sendApology")}</button>}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">{f.leadId && <Link href={`/app/customers/${f.leadId}`} className="inline-flex min-h-11 items-center font-semibold text-brand underline">{f.name || f.phone}</Link>}{f.phone && <a href={`tel:${f.phone}`} className="inline-flex min-h-11 items-center text-brand underline">{f.phone}</a>}
            {f.ticket === "open" && <button type="button" className="btn-main ml-auto" disabled={busy} onClick={() => void run(() => api.closeTicket(tenantId, f.id))}>{t("markSettled")}</button>}{f.ticket === "closed" && <span className="ml-auto font-semibold text-brand">{t("settled")}</span>}</div>
        </li>))}</ul>}
    </div>
  );
}
