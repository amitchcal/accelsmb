"use client";
import { useRef, useState } from "react";
import { CHANNEL_RULES, addDays, dayText, istDay, when, type ContentChannel, type ContentKind, type ContentPiece, type ContentStatus, type ContentView } from "@accelsmb/core";
import { Field, api } from "@/components/client";
import { Area, Choice, Empty, FormBox, Page, Tag, Text, fileData, str, useTool, type Ctx } from "./kit";

export const STATUS_TONE: Record<ContentStatus, "good" | "wait" | "bad" | "plain"> = { idea: "plain", draft: "plain", waiting: "wait", approved: "good", published: "good", failed: "bad", declined: "bad", cancelled: "plain" };
type Tool = Pick<ReturnType<typeof useTool<ContentView>>, "t" | "busy" | "run">;
const photoUrl = (ctx: Ctx, p: ContentPiece) => `/api/v1/tenants/${ctx.tenantId}/content/${p.id}/photo?v=${p.photo?.id}`;

/** The calendar, the drafts and the client's approval. The agency prepares; only the client approves (ORG-03 to ORG-06). */
export function Content({ ctx }: { ctx: Ctx }) {
  const make = ctx.caps.includes("broadcast.send"), [adding, setAdding] = useState(false), tool = useTool(ctx, () => api.content(ctx.tenantId), [ctx.tenantId]), { t, data, note, busy, run } = tool;
  const today = istDay(), list = data?.pieces ?? [], over = (p: ContentPiece) => ["published", "cancelled"].includes(p.status) || (p.status === "declined" && p.day < today);
  // Someone who only approves starts with what is waiting for them; the calendar below shows the rest.
  const mine = ctx.agency ? [] : list.filter((p) => p.status === "waiting"), open = list.filter((p) => !over(p) && !mine.includes(p)), past = list.filter(over).reverse();
  const card = (p: ContentPiece) => <Piece key={p.id} ctx={ctx} p={p} view={data!} make={make} tool={tool} />;
  const ready = mine.filter((p) => p.opened && !p.notReady.length);
  return (
    <Page t={t} title={t("co_title")} note={note} loading={!data} action={make && !!data?.channels.length && <button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("co_add")}</button>}>
      <p className="text-muted">{t("co_intro")}</p>
      {adding && data && <NewPiece view={data} tool={tool} ctx={ctx} close={() => setAdding(false)} />}
      {!ctx.agency && <section className="grid gap-3"><h2 className="text-xl font-bold">{t("co_waiting")}</h2>{mine.length === 0 && <Empty>{t("co_noneWaiting")}</Empty>}
        {mine.length > 0 && <ul className="grid gap-3">{mine.map(card)}</ul>}
        {ready.length > 1 && <button type="button" className="btn-main justify-self-start" disabled={busy} onClick={() => void run(() => api.decideContent(ctx.tenantId, ready.map((p) => ({ id: p.id, version: p.version })), true))}>{t("co_approveAll")} ({ready.length})</button>}</section>}
      <section className="grid gap-3"><h2 className="text-xl font-bold">{t("co_calendar")}</h2>{open.length === 0 && <Empty>{t("co_none")}</Empty>}<Days list={open} ctx={ctx} card={card} /></section>
      {past.length > 0 && <details className="grid gap-3"><summary className="min-h-11 cursor-pointer text-xl font-bold">{t("co_past")} ({past.length})</summary><ul className="mt-3 grid gap-3">{past.map(card)}</ul></details>}
    </Page>
  );
}
function Days({ list, ctx, card }: { list: ContentPiece[]; ctx: Ctx; card: (p: ContentPiece) => React.ReactNode }) {
  return <>{[...new Set(list.map((p) => p.day))].map((d) => <div key={d} className="grid gap-2 sm:grid-cols-[8rem_1fr] sm:gap-4"><h3 className="pt-3 font-semibold">{dayText(d, ctx.locale)}</h3><ul className="grid gap-3">{list.filter((p) => p.day === d).map(card)}</ul></div>)}</>;
}
function NewPiece({ view, tool: { t, busy, run }, ctx, close }: { view: ContentView; tool: Tool; ctx: Ctx; close: () => void }) {
  const [channel, setChannel] = useState<ContentChannel>(view.channels[0]!);
  return (
    <FormBox t={t} busy={busy} submit={t("save")} close={close} onSubmit={async (f) => { if (await run(() => api.addContent(ctx.tenantId, { title: str(f, "title"), channel, kind: str(f, "kind"), day: str(f, "day"), notes: str(f, "notes") }))) close(); }}>
      <Text label={t("co_topic")} name="title" minLength={2} maxLength={120} autoFocus /><Text label={t("day")} name="day" type="date" value={addDays(istDay(), 1)} />
      <Choice label={t("co_channel")} options={view.channels.map((c) => [c, t(`ch_${c}`)])} value={channel} onChange={setChannel} /><Choice key={channel} label={t("co_kind")} name="kind" options={CHANNEL_RULES[channel].kinds.map((k): [ContentKind, string] => [k, t(`co_${k}`)])} />
      <div className="sm:col-span-2"><Area label={`${t("co_notes")} (${t("optional")})`} hint={t("co_notesHelp")} name="notes" rows={2} required={false} /></div></FormBox>
  );
}

function Piece({ ctx, p, view, make, tool }: { ctx: Ctx; p: ContentPiece; view: ContentView; make: boolean; tool: Tool }) {
  const { t, busy, run } = tool, [open, setOpen] = useState(false), [editing, setEditing] = useState(false), [why, setWhy] = useState<string | null>(null), [copied, setCopied] = useState(false);
  const id = ctx.tenantId, own = !ctx.agency, waiting = p.status === "waiting", show = open && !!(p.body || p.photo), stale = p.problems.length > 0, version = [{ id: p.id, version: p.version }];
  const toggle = () => { if (!open && own && waiting && !p.opened) void run(() => api.openContent(id, p.id, p.version), "co_readNow"); setOpen(!open); };
  return (
    <li className={`panel grid gap-3 p-4 ${waiting ? "border-gold" : ""}`} data-testid="content-piece"><div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1"><div><p className="text-lg font-bold">{p.title}</p><p className="text-muted">{[t(`ch_${p.channel}`), t(`co_${p.kind}`), dayText(p.day, ctx.locale)].join(", ")}</p></div><span className="flex flex-wrap gap-2">{p.late && <Tag tone="bad">{t("co_late")}</Tag>}<Tag tone={STATUS_TONE[p.status]}>{t(`co_${p.status}`)}</Tag></span></div>
      {p.decisionNote && <p><strong>{t("co_ownerSaid")}:</strong> {p.decisionNote}</p>}
      {show && !editing && <Look ctx={ctx} p={p} t={t} />}
      {p.approvedBy && <p className="text-muted">{t("co_approvedBy")}: {p.approvedBy}{p.approvedAt && `, ${when(p.approvedAt, ctx.locale)}`}</p>}
      {p.postedAt && <p className="text-muted">{t("co_published")}: {when(p.postedAt, ctx.locale)}{p.postedUrl && <>, <a href={p.postedUrl} target="_blank" rel="noreferrer" className="font-semibold text-brand underline">{t("co_postLink")}</a></>}</p>}
      {editing ? <Editor ctx={ctx} p={p} view={view} tool={tool} close={() => setEditing(false)} /> : <>
        {make && (show || p.status !== "waiting") && p.notReady.length > 0 && p.status !== "idea" && <Trouble p={p} t={t} />}
        {!make && stale && <p className="font-semibold text-bad">{t("co_changed")}</p>}
        {p.status === "approved" && open && <Pack ctx={ctx} p={p} stale={stale} copied={copied} setCopied={setCopied} tool={tool} />}
        {why !== null && <form className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.decideContent(id, version, false, why))) setWhy(null); }}><Field label={t("co_why")}>{(a) => <textarea {...a} rows={2} maxLength={500} value={why} autoFocus onChange={(e) => setWhy(e.target.value)} />}</Field><div className="flex gap-2"><button className="btn-main" disabled={busy}>{t("decline")}</button><button type="button" className="btn-quiet" onClick={() => setWhy(null)}>{t("cancel")}</button></div></form>}
        <div className="flex flex-wrap gap-2">
          {(p.body || p.photo) && !(waiting && own && open) && <button type="button" className={waiting && own ? "btn-main" : "btn-quiet"} aria-expanded={open} disabled={busy} onClick={toggle}>{t(open ? "co_close" : "co_open")}</button>}
          {own && waiting && open && why === null && <><button type="button" className="btn-main" disabled={busy || !p.opened || p.notReady.length > 0} onClick={() => void run(() => api.decideContent(id, version, true))}>{t("approve")}</button><button type="button" className="btn-quiet" disabled={busy || !p.opened} onClick={() => setWhy("")}>{t("decline")}</button></>}
          {make && !["published", "cancelled"].includes(p.status) && <button type="button" className="btn-quiet" disabled={busy} onClick={() => setEditing(true)}>{t("edit")}</button>}
          {make && p.status === "draft" && !p.notReady.length && <button type="button" className="btn-main" disabled={busy} onClick={() => void run(() => api.sendContent(id, p.id))}>{t("co_send")}</button>}
          {make && !["published", "cancelled"].includes(p.status) && <button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} onClick={() => void run(() => api.cancelContent(id, p.id))}>{t("co_cancel")}</button>}</div></>}</li>
  );
}
/** The piece as people will see it, with the business's name above it. */
function Look({ ctx, p, t }: { ctx: Ctx; p: ContentPiece; t: Tool["t"] }) {
  return (
    <figure className="w-full max-w-sm overflow-hidden rounded-xl border border-line bg-white" data-testid="content-look"><figcaption className="border-b border-line px-4 py-2 text-sm font-semibold text-muted">{t(`ch_${p.channel}`)}, {dayText(p.day, ctx.locale)}</figcaption>
      {/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */}
      {p.photo && <img src={photoUrl(ctx, p)} alt={p.photo.alt} className="max-h-[28rem] w-full bg-tint object-contain" />}
      <p className="whitespace-pre-line break-words px-4 py-3">{p.body}</p></figure>
  );
}
function Trouble({ p, t }: { p: ContentPiece; t: Tool["t"] }) {
  return (
    <div className="rounded-lg bg-bad-tint p-3" role="note"><p className="font-semibold text-bad">{t(p.status === "approved" ? "co_changed" : "co_fixFirst")}</p>
      <ul className="mt-1 list-disc pl-5">{p.notReady.filter((n) => n !== "facts").map((n) => <li key={n}>{t(`nr_${n as "empty" | "long" | "photo"}`)}</li>)}{p.problems.map((x) => <li key={x.kind + x.found}><strong>{x.found}</strong>: {t(`pr_${x.kind}`)}</li>)}</ul></div>
  );
}
/** Everything needed to post by hand. The app itself never says that something was posted. */
function Pack({ ctx, p, stale, copied, setCopied, tool: { t, busy, run } }: { ctx: Ctx; p: ContentPiece; stale: boolean; copied: boolean; setCopied: (v: boolean) => void; tool: Tool }) {
  return (
    <form className="grid gap-3 rounded-lg bg-tint p-4" onSubmit={(e) => { e.preventDefault(); const url = str(new FormData(e.currentTarget), "url"); void run(() => api.postedContent(ctx.tenantId, p.id, url)); }}><p>{t("co_byYou")}</p>
      {!stale && <div className="flex flex-wrap gap-2"><button type="button" className="btn-main" onClick={() => void navigator.clipboard.writeText(p.body).then(() => setCopied(true)).catch(() => setCopied(false))}>{t(copied ? "copied" : "co_copy")}</button>{p.photo && <a className="btn-quiet" href={`${photoUrl(ctx, p)}&download`} download>{t("co_download")}</a>}</div>}
      <Text label={`${t("co_postLink")} (${t("optional")})`} name="url" type="url" required={false} placeholder="https://" /><button className="btn-quiet justify-self-start" disabled={busy}>{t("co_markPosted")}</button></form>
  );
}
function Editor({ ctx, p, view, tool, close }: { ctx: Ctx; p: ContentPiece; view: ContentView; tool: Tool; close: () => void }) {
  const { t, busy, run } = tool, [channel, setChannel] = useState(p.channel), form = useRef<HTMLFormElement>(null), id = ctx.tenantId;
  const channels = view.channels.includes(p.channel) ? view.channels : [p.channel, ...view.channels];
  const values = () => { const f = new FormData(form.current!); return { title: str(f, "title"), channel, kind: str(f, "kind"), day: str(f, "day"), notes: str(f, "notes"), body: str(f, "body") }; };
  return (
    <div className="grid gap-5 border-t border-line pt-4 lg:grid-cols-[3fr_2fr]">
      <div className="grid content-start gap-4"><form ref={form} className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.editContent(id, p.id, values()))) close(); }}>
        {p.status === "approved" && <p className="font-semibold text-gold-ink sm:col-span-2">{t("co_again")}</p>}
        <Text label={t("co_topic")} name="title" value={p.title} minLength={2} maxLength={120} /><Text label={t("day")} name="day" type="date" value={p.day} />
        <Choice label={t("co_channel")} options={channels.map((c) => [c, t(`ch_${c}`)])} value={channel} onChange={setChannel} /><Choice key={channel} label={t("co_kind")} name="kind" options={CHANNEL_RULES[channel].kinds.map((k): [ContentKind, string] => [k, t(`co_${k}`)])} value={CHANNEL_RULES[channel].kinds.includes(p.kind) ? p.kind : CHANNEL_RULES[channel].kinds[0]!} />
        <div className="sm:col-span-2"><Area label={`${t("co_notes")} (${t("optional")})`} hint={t("co_notesHelp")} name="notes" value={p.notes} rows={2} required={false} /></div>
        <div className="sm:col-span-2"><Area key={p.version} label={t("co_caption")} hint={!view.canWrite ? t("co_byHand") : !view.budgetLeft ? t("co_budgetUsed") : p.body ? t("co_replaces") : undefined} name="body" value={p.body} rows={8} maxLength={CHANNEL_RULES[channel].most} required={false} /></div>
        {p.notReady.length > 0 && p.body && <div className="sm:col-span-2"><Trouble p={p} t={t} /></div>}
        <div className="flex flex-wrap gap-3 sm:col-span-2"><button className="btn-main" disabled={busy}>{t("save")}</button>
          {view.canWrite && <button type="button" className="btn-quiet" disabled={busy || !view.budgetLeft} onClick={() => { if (!form.current!.reportValidity()) return; const { body: _, ...rest } = values(); void run(async () => { await api.editContent(id, p.id, rest); await api.writeContent(id, p.id); }); }}>{t("co_write")}</button>}
          <button type="button" className="btn-quiet" onClick={close}>{t("cancel")}</button></div></form>
        <PhotoBox ctx={ctx} p={p} view={view} tool={tool} /></div>
      <aside className="grid content-start gap-3"><h4 className="font-bold">{t("co_used")}</h4>{p.used.length ? <ul className="grid gap-2">{p.used.map((f) => <li key={f.kind + f.text} className="rounded-lg bg-tint px-3 py-2 text-sm">{f.text}</li>)}</ul> : <p className="text-muted">{t("co_usedNone")}</p>}
        <details><summary className="min-h-11 cursor-pointer font-semibold">{t("co_allFacts")} ({view.facts.length})</summary><ul className="grid max-h-80 gap-1 overflow-y-auto text-sm">{view.facts.map((f) => <li key={f.kind + f.text} className="border-b border-line py-1">{f.text}</li>)}</ul></details></aside></div>
  );
}
function PhotoBox({ ctx, p, view, tool: { t, busy, run } }: { ctx: Ctx; p: ContentPiece; view: ContentView; tool: Tool }) {
  const id = ctx.tenantId;
  return (
    <section className="grid gap-3 border-t border-line pt-4"><h4 className="font-bold">{t("co_photo")}</h4>
      {/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */}
      {p.photo && <div className="flex items-end gap-3"><img src={photoUrl(ctx, p)} alt={p.photo.alt} className="h-32 rounded-lg" /><button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} onClick={() => void run(() => api.dropContentPhoto(id, p.id))}>{t("remove")}</button></div>}
      {/* eslint-disable-next-line @next/next/no-img-element -- already small and in WebP */}
      {view.photos.length > 0 && <><p className="font-semibold">{t("co_sitePhoto")}</p><div className="flex flex-wrap gap-2">{view.photos.map((m) => <button key={m.id} type="button" disabled={busy} className="rounded-lg border border-line p-1" onClick={() => void run(() => api.contentPhoto(id, p.id, { mediaId: m.id }))}><img src={`/api/v1/media/${m.id}`} alt={m.alt} className="h-16 rounded" /></button>)}</div></>}
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const el = e.currentTarget, f = new FormData(el), file = f.get("file") as File; void run(async () => { await api.contentPhoto(id, p.id, { data: await fileData(file), alt: str(f, "alt") }); el.reset(); }); }}>
        <Field label={t("co_photo")}>{(a) => <input {...a} name="file" type="file" accept="image/jpeg,image/png,image/webp" required />}</Field><Text label={t("co_photoAlt")} name="alt" minLength={2} maxLength={160} /><button className="btn-quiet justify-self-start" disabled={busy}>{t("co_addPhoto")}</button></form></section>
  );
}
