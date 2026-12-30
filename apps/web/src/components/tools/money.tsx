"use client";
import { useState } from "react";
import { addDays, dayText, formatPaise, istDay, rupeesToPaise, sumLines, when, type Bill } from "@accelsmb/core";
import { api } from "@/components/client";
import { Choice, Empty, FormBox, Page, Person, Tag, Text, Who, num, orNull, str, useTool, type Ctx } from "./kit";

const HOW = ["cash", "upi", "card", "bank"] as const;
export function Bills({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, () => api.bills(ctx.tenantId), [ctx.tenantId]);
  const [adding, setAdding] = useState(false), [lines, setLines] = useState([0]), [paying, setPaying] = useState<string | null>(null);
  const tone = (b: Bill) => (b.status === "paid" || b.status === "accepted" ? "good" : b.status === "declined" || b.status === "cancelled" ? "bad" : "wait");
  return (
    <Page t={t} title={t("bills")} note={note} loading={!data} action={<button type="button" className="btn-main" onClick={() => { setLines([0]); setAdding(true); }}>{t("newBill")}</button>}>
      {adding && <FormBox t={t} busy={busy} submit={t("sendBill")} close={() => setAdding(false)} onSubmit={async (f) => {
        const list = lines.map((i) => ({ name: str(f, `n${i}`), qty: num(f, `q${i}`), pricePaise: rupeesToPaise(num(f, `p${i}`)) }));
        if (await run(() => api.createBill(ctx.tenantId, { kind: str(f, "kind"), leadId: str(f, "leadId"), title: str(f, "title"), lines: list, discountPaise: rupeesToPaise(num(f, "discount")), note: str(f, "note"), dueOn: orNull(f, "due") }))) setAdding(false);
      }}>
        <Person ctx={ctx} /><Choice label={t("bills")} name="kind" options={[["estimate", t("bill_estimate")], ["invoice", t("bill_invoice")]]} /><Text label={t("billTitle")} name="title" minLength={2} maxLength={160} />
        <div className="grid gap-3 sm:col-span-2">{lines.map((i) => <div key={i} className="grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-[1fr_6rem_8rem_auto] sm:items-end"><div className="col-span-2 sm:col-span-1"><Text label={t("lineName")} name={`n${i}`} maxLength={160} /></div><Text label={t("quantity")} name={`q${i}`} type="number" min={1} value={1} /><Text label={t("price")} name={`p${i}`} type="number" min={0} step="0.01" />{lines.length > 1 && <button type="button" className="btn text-bad" onClick={() => setLines(lines.filter((x) => x !== i))}>{t("remove")}</button>}</div>)}
          <button type="button" className="btn-quiet justify-self-start" onClick={() => setLines([...lines, Math.max(...lines) + 1])}>{t("addLine")}</button></div>
        <Text label={`${t("discount")} (₹)`} name="discount" type="number" min={0} step="0.01" value={0} /><Text label={`${t("dueOn")} (${t("optional")})`} name="due" type="date" min={istDay()} required={false} />
        <div className="sm:col-span-2"><Text label={`${t("notes")} (${t("optional")})`} name="note" required={false} maxLength={1000} /></div>
      </FormBox>}
      {data?.length === 0 && <Empty>{t("noBills")}</Empty>}
      <ul className="grid gap-3">{data?.map((b) => (
        <li key={b.id} className="panel grid gap-2 p-4" data-testid={`bill-${b.number}`}><div className="flex flex-wrap items-baseline justify-between gap-x-4"><p className="text-lg"><strong>{b.title}</strong></p><strong className="text-xl tabular-nums">{formatPaise(b.totalPaise)}</strong></div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><span>{t(`bill_${b.kind}`)} {b.number}</span><Who ctx={ctx} leadId={b.leadId}>{b.name || b.phone}</Who><Tag tone={tone(b)}>{t(`bs_${b.status}`)}</Tag>{b.paidHow && b.paidHow !== "online" && <span className="text-muted">{t(`how_${b.paidHow}` as "how_cash")}</span>}{b.dueOn && b.status === "sent" && <span className="text-muted">{t("dueOn")} {dayText(b.dueOn, ctx.locale)}</span>}</p>
          <details><summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand">{b.lines.length} × {t("lineName")}</summary><ul>{b.lines.map((l, i) => <li key={i} className="flex justify-between gap-4"><span>{l.qty} × {l.name}</span><span className="tabular-nums">{formatPaise(l.qty * l.pricePaise)}</span></li>)}</ul>{b.discountPaise > 0 && <p className="flex justify-between gap-4"><span>{t("discount")}</span><span className="tabular-nums">{formatPaise(sumLines(b.lines) - b.totalPaise)}</span></p>}{b.note && <p>{b.note}</p>}</details>
          <div className="flex flex-wrap items-center gap-2"><a className="btn-quiet" href={b.url} target="_blank" rel="noreferrer">{t("printPage")}</a><button type="button" className="btn-quiet" onClick={() => void navigator.clipboard?.writeText(b.url)}>{t("copyLink")}</button>
            {b.status === "sent" && b.kind === "invoice" && <button type="button" className="btn-main" disabled={busy} onClick={() => setPaying(paying === b.id ? null : b.id)}>{t("receivedBy")}</button>}
            {b.status === "sent" && <button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} onClick={() => void run(() => api.cancelBill(ctx.tenantId, b.id))}>{t("cancelBill")}</button>}</div>
          {paying === b.id && <div className="flex flex-wrap gap-2" role="group" aria-label={t("receivedBy")}>{HOW.map((h) => <button key={h} type="button" className="btn-main" disabled={busy} onClick={async () => { if (await run(() => api.billReceived(ctx.tenantId, b.id, h))) setPaying(null); }}>{t(`how_${h}`)}</button>)}</div>}
        </li>))}</ul>
    </Page>
  );
}
export function Members({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, () => api.members(ctx.tenantId), [ctx.tenantId]), [adding, setAdding] = useState(false);
  return (
    <Page t={t} title={t("members")} note={note} loading={!data} action={ctx.caps.includes("bills.manage") && <button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("newMember")}</button>}>
      {adding && <FormBox t={t} busy={busy} submit={t("sendBill")} close={() => setAdding(false)} onSubmit={async (f) => { if (await run(() => api.startMembership(ctx.tenantId, { leadId: str(f, "leadId"), plan: str(f, "plan"), pricePaise: rupeesToPaise(num(f, "price")), months: num(f, "months"), startsOn: str(f, "starts") }))) setAdding(false); }}>
        <Person ctx={ctx} /><Text label={t("plan")} name="plan" minLength={2} maxLength={80} /><Text label={t("price")} name="price" type="number" min={0} step="0.01" /><Text label={t("months")} name="months" type="number" min={1} max={60} value={1} /><Text label={t("startsOn")} name="starts" type="date" value={istDay()} min={addDays(istDay(), -365)} /></FormBox>}
      {data?.length === 0 && <Empty>{t("noMembers")}</Empty>}
      {!!data?.length && <ul className="panel divide-y divide-line">{data.map((m) => <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="flex flex-wrap items-center gap-x-3"><Who ctx={ctx} leadId={m.leadId}>{m.name || m.phone}</Who><Tag tone={m.daysLeft < 0 ? "bad" : m.daysLeft <= 7 ? "wait" : "good"}>{m.daysLeft < 0 ? t("ended") : `${t("validUntil")} ${dayText(m.expiresOn, ctx.locale)}`}</Tag></p><p className="text-muted">{m.plan}{m.lastVisit && `, ${t("lastVisit")} ${dayText(m.lastVisit, ctx.locale)}`}</p></div>
        {m.hereToday ? <span className="font-semibold text-brand">{t("presentToday")}</span> : m.daysLeft >= 0 && <button type="button" className="btn-quiet" disabled={busy} onClick={() => void run(() => api.checkIn(ctx.tenantId, m.leadId))}>{t("markPresent")}</button>}</li>)}</ul>}
    </Page>
  );
}
export function Day({ ctx }: { ctx: Ctx }) {
  const [outlet, setOutlet] = useState(ctx.outletId ?? ctx.outlets[0]?.id ?? "");
  const { t, data, note, busy, run } = useTool(ctx, () => api.staffDay(ctx.tenantId, outlet || undefined), [ctx.tenantId, outlet]);
  const closed = data?.closes.some((c) => c.day === istDay());
  return (
    <Page t={t} title={t("staffDay")} note={note} loading={!data} action={!ctx.agency && data && <button type="button" className={data.onDuty ? "btn-quiet" : "btn-main"} disabled={busy} onClick={() => void run(() => api.clock(ctx.tenantId, !data.onDuty))}>{t(data.onDuty ? "clockOut" : "clockIn")}</button>}>
      {!ctx.outletId && ctx.outlets.length > 1 && <Choice label={t("outlet")} options={ctx.outlets.map((o) => [o.id, o.name])} value={outlet} onChange={setOutlet} />}
      {data && <><section><h2 className="mb-2 text-xl font-bold">{t("todayShifts")}</h2>{data.shifts.length ? <ul className="panel divide-y divide-line">{data.shifts.map((s) => <li key={s.id} className="flex justify-between gap-3 p-4"><strong>{s.name}</strong><span>{when(s.startedAt, ctx.locale)} – {s.endedAt ? when(s.endedAt, ctx.locale) : t("onDuty")}</span></li>)}</ul> : <Empty>{t("noShifts")}</Empty>}</section>
        {!closed && <section className="grid gap-3"><h2 className="text-xl font-bold">{t("closeDay")}</h2><p className="flex justify-between gap-3 text-lg"><span>{t("expectedCash")}</span><strong className="tabular-nums">{formatPaise(data.expectedPaise)}</strong></p>
          <FormBox t={t} busy={busy} submit={t("closeDay")} onSubmit={(f) => run(() => api.closeDay(ctx.tenantId, { countedPaise: rupeesToPaise(num(f, "counted")), note: str(f, "note"), outletId: outlet || null }))}><Text label={t("countedCash")} name="counted" type="number" min={0} step="0.01" /><Text label={`${t("notes")} (${t("optional")})`} name="note" required={false} maxLength={500} /></FormBox></section>}
        {data.closes.length > 0 && <section><h2 className="mb-2 text-xl font-bold">{t("pastCloses")}</h2><ul className="panel divide-y divide-line">{data.closes.map((c) => <li key={c.id} className="grid gap-1 p-4"><p className="flex justify-between gap-3"><strong>{dayText(c.day, ctx.locale)}</strong><span className="tabular-nums">{formatPaise(c.countedPaise)}</span></p><p className={c.countedPaise === c.expectedPaise ? "text-muted" : "font-semibold text-bad"}>{t("difference")}: {formatPaise(c.countedPaise - c.expectedPaise)}</p>{(c.note || c.by) && <p className="text-muted">{[c.by, c.note].filter(Boolean).join(", ")}</p>}</li>)}</ul></section>}</>}
    </Page>
  );
}
