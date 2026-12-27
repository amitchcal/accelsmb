"use client";
import { useRef, useState } from "react";
import { dayText, formatPaise, istDay, when, type CustomerFile, type GooglePost, type GoogleReview, type Report } from "@accelsmb/core";
import { Field, api } from "@/components/client";
import { Area, Choice, Empty, FormBox, Page, Tag, Text, Who, fileData, num, orNull, str, useTool, type Ctx } from "./kit";

export function Files({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, () => api.files(ctx.tenantId), [ctx.tenantId]);
  return (
    <Page t={t} title={t("files")} note={note} loading={!data}>{data?.length === 0 && <Empty>{t("noFiles")}</Empty>}
      <ul className="grid gap-4">{data?.map((f) => <FileCard key={`${f.id}${f.status}`} ctx={ctx} file={f} busy={busy} t={t} decide={(status, reading) => run(() => api.reviewFile(ctx.tenantId, f.id, { status, reading }))} />)}</ul></Page>
  );
}
function FileCard({ ctx, file: f, busy, decide, t }: { ctx: Ctx; file: CustomerFile; busy: boolean; decide: (s: "approved" | "refused", reading: string) => unknown; t: ReturnType<typeof useTool>["t"] }) {
  const [reading, setReading] = useState(f.reading), src = `/api/v1/tenants/${ctx.tenantId}/files/${f.id}`, isPicture = f.mime.startsWith("image/");
  return (
    <li className={`panel grid gap-3 p-4 ${f.status === "new" && f.kind !== "report" ? "border-gold" : ""}`} data-testid={`file-${f.kind}`}><p className="flex flex-wrap items-center gap-x-3 gap-y-1"><strong className="text-lg">{t(`fk_${f.kind}`)}</strong><Who ctx={ctx} leadId={f.leadId}>{f.name || f.phone}</Who>{f.orderNumber && <span>#{f.orderNumber}</span>}{f.kind !== "report" && <Tag tone={f.status === "new" ? "wait" : f.status === "approved" ? "good" : "bad"}>{t(`fs_${f.status}`)}</Tag>}<span className="text-muted">{when(f.createdAt, ctx.locale)}</span></p>
      <a href={src} target="_blank" rel="noreferrer" className="justify-self-start font-semibold text-brand underline">
        {/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */}
        {isPicture && <img src={src} alt={t(`fk_${f.kind}`)} loading="lazy" className="mb-1 max-h-72 rounded-lg" />}{t("openPicture")}</a>
      {f.status === "new" && f.kind !== "report" ? <><Field label={t("fileReading")} hint={t("readingHelp")}>{(p) => <textarea {...p} rows={3} maxLength={4000} value={reading} onChange={(e) => setReading(e.target.value)} />}</Field>
        <div className="flex flex-wrap gap-2"><button type="button" className="btn-main" disabled={busy} onClick={() => void decide("approved", reading)}>{t("approve")}</button><button type="button" className="btn-quiet" disabled={busy} onClick={() => void decide("refused", reading)}>{t("refuse")}</button></div></> : f.reading && <p className="whitespace-pre-line">{f.reading}</p>}</li>
  );
}
export function Batches({ ctx }: { ctx: Ctx }) {
  const [outlet, setOutlet] = useState(ctx.outletId ?? ctx.outlets[0]?.id ?? ""), [adding, setAdding] = useState(false), [counting, setCounting] = useState<string | null>(null);
  const { t, data, note, busy, run } = useTool(ctx, async () => { const [s, items] = await Promise.all([api.stockLevels(ctx.tenantId, outlet), api.catalog(ctx.tenantId)]); return { ...s, items }; }, [ctx.tenantId, outlet]);
  return (
    <Page t={t} title={t("batches")} note={note} loading={!data} action={<button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("addBatch")}</button>}>
      {!ctx.outletId && ctx.outlets.length > 1 && <Choice label={t("outlet")} options={ctx.outlets.map((o) => [o.id, o.name])} value={outlet} onChange={setOutlet} />}
      {adding && data && <FormBox t={t} busy={busy} submit={t("addBatch")} close={() => setAdding(false)} onSubmit={async (f) => { if (await run(() => api.addBatch(ctx.tenantId, { outletId: outlet, itemId: str(f, "item"), batch: str(f, "batch"), expiresOn: orNull(f, "expires"), quantity: num(f, "qty") }))) setAdding(false); }}>
        <Choice label={t("itemName")} name="item" options={data.items.map((i) => [i.id, i.name])} /><Text label={t("quantity")} name="qty" type="number" min={1} /><Text label={`${t("batchNo")} (${t("optional")})`} name="batch" required={false} maxLength={60} /><Text label={`${t("expiresOn")} (${t("optional")})`} name="expires" type="date" min={istDay()} required={false} /></FormBox>}
      {data?.levels.some((l) => l.low) && <section><h2 className="mb-2 text-xl font-bold">{t("lowStock")}</h2><ul className="panel divide-y divide-line border-gold">{data.levels.filter((l) => l.low).map((l) => <li key={l.itemId} className="flex justify-between gap-3 p-4"><strong>{l.name}</strong><span className="font-semibold tabular-nums text-bad">{l.quantity}</span></li>)}</ul></section>}
      {data?.batches.length === 0 && <Empty>{t("noBatches")}</Empty>}
      {!!data?.batches.length && <ul className="panel divide-y divide-line">{data.batches.map((b) => <li key={b.id} className="grid gap-2 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="flex flex-wrap items-center gap-x-3"><strong>{b.name}</strong>{b.expiresOn && b.daysLeft !== null && <Tag tone={b.daysLeft < 0 ? "bad" : b.daysLeft <= 30 ? "wait" : "plain"}>{b.daysLeft < 0 ? t("expired") : `${t("expiresOn")} ${dayText(b.expiresOn, ctx.locale)}`}</Tag>}</p><p className="text-muted">{b.batch}</p></div><div className="flex items-center gap-3"><strong className="text-xl tabular-nums">{b.quantity}</strong><button type="button" className="btn-quiet" aria-label={`${t("correctCount")}: ${b.name}`} onClick={() => setCounting(counting === b.id ? null : b.id)}>{t("correctCount")}</button></div></div>
        {counting === b.id && <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await run(() => api.countBatch(ctx.tenantId, b.id, num(f, "qty")))) setCounting(null); }}><Text label={t("quantity")} name="qty" type="number" min={0} value={b.quantity} autoFocus /><button className="btn-main" disabled={busy}>{t("save")}</button></form>}</li>)}</ul>}
    </Page>
  );
}
export function Google({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, () => api.google(ctx.tenantId), [ctx.tenantId]), [places, setPlaces] = useState<{ id: string; name: string }[] | null>(null), [writing, setWriting] = useState(false);
  const tone = (s: GoogleReview["status"] | GooglePost["status"]) => (s === "posted" ? "good" : s === "failed" || s === "cancelled" ? "bad" : s === "test" ? "plain" : "wait");
  return (
    <Page t={t} title={t("googleTitle")} note={note} loading={!data} action={data && !data.inCalendar && <button type="button" className="btn-main" onClick={() => setWriting(true)}>{t("newPost")}</button>}>
      {data && <>{!data.connected && <div className="panel grid gap-3 border-gold bg-gold-tint p-4"><p>{t("googleOff")}</p>{data.ready && <button type="button" className="btn-main justify-self-start" disabled={busy} onClick={() => void run(async () => location.assign((await api.googleConnect(ctx.tenantId)).url))}>{t("googleConnect")}</button>}</div>}
        {data.error && <p className="font-semibold text-bad">{data.error}</p>}
        {data.connected && <div className="panel flex flex-wrap items-center gap-3 p-4"><p className="mr-auto font-bold">{data.place ?? t("choosePlace")}</p>{!data.place && !places && <button type="button" className="btn-main" disabled={busy} onClick={() => void run(async () => setPlaces(await api.googlePlaces(ctx.tenantId)))}>{t("choosePlace")}</button>}{places?.map((p) => <button key={p.id} type="button" className="btn-quiet" disabled={busy} onClick={async () => { if (await run(() => api.setGooglePlace(ctx.tenantId, p.id))) setPlaces(null); }}>{p.name}</button>)}{data.place && <button type="button" className="btn-quiet" disabled={busy} onClick={() => void run(() => api.pushHours(ctx.tenantId))}>{t("pushHours")}</button>}</div>}
        {writing && <FormBox t={t} busy={busy} submit={t("save")} close={() => setWriting(false)} onSubmit={async (f) => { if (await run(() => api.createPost(ctx.tenantId, { summary: str(f, "summary"), linkTarget: str(f, "target") }))) setWriting(false); }}><div className="sm:col-span-2"><Area label={t("message")} name="summary" maxLength={1500} rows={4} /></div><Choice label={t("linkTarget")} name="target" options={(["site", "order", "book"] as const).map((k) => [k, t(`lt_${k}`)])} /></FormBox>}
        <section className="grid gap-3"><h2 className="text-xl font-bold">{t("reviews")}</h2>{data.reviews.length === 0 && <Empty>{t("noGoogleReviews")}</Empty>}<ul className="grid gap-3">{data.reviews.map((r) => <li key={`${r.id}${r.status}`} className={`panel grid gap-2 p-4 ${r.rating <= 3 && r.status !== "posted" ? "border-bad" : ""}`}><p className="flex flex-wrap items-center gap-x-3"><strong className="text-lg">{r.rating} / 5</strong><span>{r.author}</span><Tag tone={tone(r.status)}>{t(`gs_${r.status}`)}</Tag><span className="text-muted">{when(r.reviewedAt, ctx.locale)}</span></p>{r.comment && <p className="whitespace-pre-line">{r.comment}</p>}{r.error && <p className="text-bad">{r.error}</p>}
          <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(() => api.googleReply(ctx.tenantId, r.id, str(f, "reply"))); }}><Area label={t("yourAnswer")} name="reply" value={r.reply} maxLength={4000} rows={2} /><button className="btn-quiet justify-self-start" disabled={busy}>{t("sendAnswer")}</button></form></li>)}</ul></section>
        <section className="grid gap-3"><h2 className="text-xl font-bold">{t("posts")}</h2>{data.inCalendar && <p>{t("co_googleHere")}</p>}{data.posts.length === 0 && <Empty>{t("noPosts")}</Empty>}<ul className="grid gap-3">{data.posts.map((p) => <li key={`${p.id}${p.status}`} className="panel grid gap-2 p-4"><p className="flex flex-wrap items-center gap-x-3"><Tag tone={tone(p.status)}>{t(`gs_${p.status}`)}</Tag><span className="text-muted">{when(p.createdAt, ctx.locale)}</span></p>
          {!data.inCalendar && (p.status === "draft" || p.status === "failed") ? <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(() => api.publishPost(ctx.tenantId, p.id, str(f, "summary"))); }}><Area label={t("message")} name="summary" value={p.summary} maxLength={1500} rows={4} /><button className="btn-main justify-self-start" disabled={busy}>{t("publish")}</button></form> : <p className="whitespace-pre-line">{p.summary}</p>}{p.error && <p className="text-bad">{p.error}</p>}</li>)}</ul></section></>}
    </Page>
  );
}
export function Reports({ ctx }: { ctx: Ctx }) {
  const [days, setDays] = useState<"7" | "30" | "90">("30"), [open, setOpen] = useState<string | null>(null);
  const { t, data, note } = useTool(ctx, async () => { const [reports, sources, board] = await Promise.all([api.reports(ctx.tenantId), api.sourceReport(ctx.tenantId, Number(days)), api.outletBoard(ctx.tenantId, Number(days))]); return { reports, sources, board }; }, [ctx.tenantId, days]);
  const num = "p-3 text-right tabular-nums", most = Math.max(1, ...(data?.sources.map((s) => s.leads) ?? [])), shown = data?.reports.find((r) => r.id === open) ?? data?.reports[0];
  return (
    <Page t={t} title={t("reports")} note={note} loading={!data} action={data?.reports.length ? <button type="button" className="btn-quiet no-print" onClick={() => window.print()}>{t("printPage")}</button> : undefined}>
      {data && <>{data.reports.length === 0 && <Empty>{t("noReports")}</Empty>}
        {data.reports.length > 1 && <div className="no-print"><Choice label={t("reports")} options={data.reports.map((r) => [r.id, `${t(r.kind)}, ${dayText(r.data.from, ctx.locale)}`])} value={shown?.id} onChange={setOpen} /></div>}
        {shown && <ReportSheet ctx={ctx} report={shown} t={t} />}
        <div className="no-print flex gap-2" role="group" aria-label={t("day")}>{(["7", "30", "90"] as const).map((d) => <button key={d} type="button" aria-pressed={days === d} className={days === d ? "btn-main" : "btn-quiet"} onClick={() => setDays(d)}>{d} {t("daysWord")}</button>)}</div>
        <section className="grid gap-2"><h2 className="text-xl font-bold">{t("sourcesTitle")}</h2>{data.sources.length === 0 ? <Empty>{t("noCustomers")}</Empty> : <ul className="panel divide-y divide-line">{data.sources.map((s) => <li key={s.medium} className="grid gap-1 p-4"><p className="flex flex-wrap justify-between gap-x-4"><strong>{t(`m_${s.medium}`)}</strong><span className="tabular-nums">{t("newLeads")}: {s.leads}. {t("orders")}: {s.orders}. {formatPaise(s.salesPaise)}</span></p><span aria-hidden className="h-2 rounded-full bg-brand" style={{ width: `${Math.max(2, (s.leads / most) * 100)}%` }} /></li>)}</ul>}</section>
        <section className="grid gap-2"><h2 className="text-xl font-bold">{t("outletBoard")}</h2><div className="panel overflow-x-auto"><table className="w-full min-w-[46rem]"><thead><tr className="border-b border-line text-left">{[t("outlet"), t("orders"), t("directSales"), t("appSales"), t("counterSales"), t("directShare"), t("acceptTime"), t("lostOrders"), t("complaints")].map((h, i) => <th key={h} scope="col" className={`p-3 align-bottom ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>{data.board.outlets.map((o) => <tr key={o.id} className="border-b border-line last:border-0"><th scope="row" className="p-3 text-left">{o.name}</th><td className={num}>{o.orders}</td><td className={num}>{formatPaise(o.directPaise)}</td><td className={num}>{formatPaise(o.appsPaise)}</td><td className={num}>{formatPaise(o.counterPaise)}</td><td className={num}>{o.directShare === null ? "" : `${o.directShare}%`}</td><td className={num}>{o.acceptSeconds ? `${o.acceptSeconds} ${t("seconds")}` : ""}</td><td className={num}>{o.lost}</td><td className={num}>{o.complaints}</td></tr>)}</tbody></table></div></section></>}
    </Page>
  );
}
function ReportSheet({ ctx, report: r, t }: { ctx: Ctx; report: Report; t: ReturnType<typeof useTool>["t"] }) {
  const d = r.data, rows: [string, string | number][] = [[t("newLeads"), d.leads], [t("chats"), d.chats], [t("aiReplies"), d.aiReplies], [t("calls"), d.calls], [t("recoveredCalls"), d.recovered], [t("orders"), d.orders], [t("bookings"), d.bookings], [t("reviews"), d.reviews], ...(d.averageRating ? [[t("averageRating"), d.averageRating] as [string, number]] : [])];
  return (
    <article className="panel grid gap-4 p-5"><h2 className="text-xl font-bold">{t(r.kind)}, {dayText(d.from, ctx.locale)} – {dayText(d.to, ctx.locale)}</h2>
      <p className="text-lg">{t("sales")} <strong className="block text-4xl tabular-nums">{formatPaise(d.salesPaise)}</strong></p>
      {d.commissionSavedPaise > 0 && <p className="rounded-lg bg-tint p-4"><strong>{t("commissionSaved")}: {formatPaise(d.commissionSavedPaise)}</strong><span className="block text-muted">{t("commissionHelp")} {d.commissionPercent}%</span></p>}
      <dl className="grid gap-x-8 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line py-2"><dt>{k}</dt><dd className="font-bold tabular-nums">{v}</dd></div>)}</dl>
      {!!d.content?.length && <section className="grid gap-2"><h3 className="text-lg font-bold">{t("co_results")}</h3><p className="text-muted">{t("co_resultsHelp")}</p><ul className="divide-y divide-line">{d.content.map((c) => <li key={c.id} className="grid gap-x-6 py-2 sm:grid-cols-[1fr_auto]"><p><strong>{c.title}</strong> <span className="text-muted">{t(`co_${c.kind}`)}, {t(`ch_${c.channel}`)}</span></p><p className="tabular-nums sm:text-right">{c.traced ? <>{t("co_visits")}: {c.visits}. {t("newLeads")}: {c.leads}. {t("orders")}: {c.orders}. {formatPaise(c.salesPaise)}</> : t("co_untraced")}</p></li>)}</ul></section>}</article>
  );
}
export function Support({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, () => api.requests(ctx.tenantId), [ctx.tenantId]);
  const recorder = useRef<MediaRecorder | null>(null), [recording, setRecording] = useState(false), [voice, setVoice] = useState<{ data: string; type: string; url: string } | null>(null), [error, setError] = useState(false), [body, setBody] = useState("");
  const record = async () => {
    setError(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(stream), parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((x) => x.stop()); setRecording(false); const blob = new Blob(parts, { type: r.mimeType || "audio/webm" }); void fileData(new File([blob], "voice")).then((data) => setVoice({ data, type: blob.type, url: URL.createObjectURL(blob) })); };
      recorder.current = r; r.start(); setRecording(true); setTimeout(() => { if (r.state === "recording") r.stop(); }, 180_000);
    } catch { setError(true); }
  };
  return (
    <Page t={t} title={t("support")} note={note} loading={!data}><p>{t("supportHelp")} {ctx.supportPhone && <a href={`tel:${ctx.supportPhone}`} className="font-semibold text-brand underline">{ctx.supportPhone}</a>}</p>
      {!ctx.agency && <form className="panel grid gap-4 border-brand p-5" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.createRequest(ctx.tenantId, { body, ...(voice ? { audio: voice.data, audioType: voice.type } : {}) }))) { setBody(""); setVoice(null); } }}>
        <Field label={t("message")}>{(p) => <textarea {...p} rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} required={!voice} />}</Field>
        {voice && <audio controls src={voice.url} className="w-full" />}{error && <p role="alert" className="font-semibold text-bad">{t("noMicrophone")}</p>}
        <div className="flex flex-wrap gap-3"><button className="btn-main" disabled={busy || recording}>{t("sendRequest")}</button><button type="button" className={recording ? "btn bg-bad text-white" : "btn-quiet"} onClick={() => (recording ? recorder.current?.stop() : void record())}>{t(recording ? "stopRecording" : "recordVoice")}</button>{voice && <button type="button" className="btn text-bad" onClick={() => setVoice(null)}>{t("remove")}</button>}</div></form>}
      {data?.length === 0 && <Empty>{t("noRequests")}</Empty>}
      <ul className="grid gap-3">{data?.map((q) => <li key={q.id} className="panel grid gap-2 p-4"><p className="flex flex-wrap items-center gap-x-3"><Tag tone={q.status === "done" ? "good" : "wait"}>{t(`rq_${q.status}`)}</Tag><span className="text-muted">{[q.by, when(q.createdAt, ctx.locale)].filter(Boolean).join(", ")}</span></p>{q.body && <p className="whitespace-pre-line">{q.body}</p>}{q.hasAudio && <audio controls preload="none" className="w-full" src={`/api/v1/tenants/${ctx.tenantId}/requests/${q.id}/audio`} />}{q.answer && <p className="rounded-lg bg-tint p-3 font-semibold">{q.answer}</p>}</li>)}</ul>
    </Page>
  );
}
