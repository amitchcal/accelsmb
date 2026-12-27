"use client";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { CHANNEL_RULES, LANGUAGE_CODES, LOCALE_NAMES, MOST_PHOTOS, PHOTO_LABELS, canSend, addDays, dayText, formatPaise, istDay, when, type ContentChannel, type ContentKind, type ContentPiece, type ContentStatus, type ContentView, type Locale, type PhotoLabel, type Point, type SharedPhoto } from "@accelsmb/core";
import { Field, api } from "@/components/client";
import { PageBody } from "@/components/page-body";
import { Family, LanguageTag, Reader, Search, Send, Settings, Topics } from "./content-more";
import { Area, Choice, Empty, FormBox, Page, Tag, Text, fileData, str, useTool, type Ctx } from "./kit";

const PinMap = dynamic(() => import("@/components/map").then((m) => m.PinMap), { ssr: false });
export const STATUS_TONE: Record<ContentStatus, "good" | "wait" | "bad" | "plain"> = { idea: "plain", draft: "plain", waiting: "wait", approved: "good", published: "good", failed: "bad", declined: "bad", cancelled: "plain" };
export type Tool = Pick<ReturnType<typeof useTool<ContentView>>, "t" | "busy" | "run">;
const photoUrl = (ctx: Ctx, p: ContentPiece, photo = p.photo!.id) => `/api/v1/tenants/${ctx.tenantId}/content/${p.id}/photo?photo=${photo}`;

/** The calendar, the drafts and the client's approval. The agency prepares; only the client approves (ORG-03 to ORG-06). */
export function Content({ ctx }: { ctx: Ctx }) {
  const make = ctx.caps.includes("content.prepare"), [adding, setAdding] = useState(false), tool = useTool(ctx, () => api.content(ctx.tenantId), [ctx.tenantId]), { t, data, note, busy, run } = tool;
  const today = istDay(), all = data?.pieces ?? [], onSite = all.filter((p) => p.status === "published" && p.page?.live), list = all.filter((p) => !onSite.includes(p)), over = (p: ContentPiece) => ["published", "cancelled"].includes(p.status) || (p.status === "declined" && p.day < today);
  // Someone who only approves starts with what is waiting for them; the calendar below shows the rest.
  const mine = ctx.agency ? [] : list.filter((p) => p.status === "waiting"), open = list.filter((p) => !over(p) && !mine.includes(p)), past = list.filter(over).reverse();
  const card = (p: ContentPiece) => <Piece key={p.id} ctx={ctx} p={p} view={data!} make={make} tool={tool} />;
  const ready = mine.filter((p) => p.opened && !p.notReady.length);
  return (
    <Page t={t} title={t("co_title")} note={note} loading={!data} action={make && !!data?.choices.length && <button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("co_add")}</button>}>
      <p className="text-muted">{t("co_intro")}</p>
      {adding && data && <NewPiece view={data} tool={tool} ctx={ctx} close={() => setAdding(false)} />}
      {data?.settings && <Settings ctx={ctx} view={data} tool={tool} />}{make && data && <Topics ctx={ctx} view={data} tool={tool} />}
      {!ctx.agency && <section className="grid gap-3"><h2 className="text-xl font-bold">{t("co_waiting")}</h2>{mine.length === 0 && <Empty>{t("co_noneWaiting")}</Empty>}
        {mine.length > 0 && <ul className="grid gap-3">{mine.map(card)}</ul>}
        {ready.length > 1 && <button type="button" className="btn-main justify-self-start" disabled={busy} onClick={() => void run(() => api.decideContent(ctx.tenantId, ready.map((p) => ({ id: p.id, version: p.version })), true))}>{t("co_approveAll")} ({ready.length})</button>}</section>}
      {data?.canShare && <Library ctx={ctx} view={data} tool={tool} />}
      <section className="grid gap-3"><h2 className="text-xl font-bold">{t("co_calendar")}</h2>{open.length === 0 && <Empty>{t("co_none")}</Empty>}<Days list={open} ctx={ctx} card={card} /></section>
      {onSite.length > 0 && <section className="grid gap-3"><h2 className="text-xl font-bold">{t("co_onSite")}</h2><ul className="grid gap-3">{onSite.map(card)}</ul></section>}
      {data?.searchOn && <Search ctx={ctx} />}
      {data && !data.canShare && data.library.length > 0 && <Library ctx={ctx} view={data} tool={tool} />}
      {past.length > 0 && <details className="grid gap-3"><summary className="min-h-11 cursor-pointer text-xl font-bold">{t("co_past")} ({past.length})</summary><ul className="mt-3 grid gap-3">{past.map(card)}</ul></details>}
    </Page>
  );
}
function Days({ list, ctx, card }: { list: ContentPiece[]; ctx: Ctx; card: (p: ContentPiece) => React.ReactNode }) {
  return <>{[...new Set(list.map((p) => p.day))].map((d) => <div key={d} className="grid gap-2 sm:grid-cols-[8rem_1fr] sm:gap-4"><h3 className="pt-3 font-semibold">{dayText(d, ctx.locale)}</h3><ul className="grid gap-3">{list.filter((p) => p.day === d).map(card)}</ul></div>)}</>;
}
function NewPiece({ view, tool: { t, busy, run }, ctx, close }: { view: ContentView; tool: Tool; ctx: Ctx; close: () => void }) {
  const [channel, setChannel] = useState<ContentChannel>(view.choices[0]!.channel), kinds = view.choices.find((c) => c.channel === channel)!.kinds;
  return (
    <FormBox t={t} busy={busy} submit={t("save")} close={close} onSubmit={async (f) => { if (await run(() => api.addContent(ctx.tenantId, { title: str(f, "title"), channel, kind: str(f, "kind"), day: str(f, "day"), notes: str(f, "notes"), locale: str(f, "locale") || view.mainLocale }))) close(); }}>
      <Text label={t("co_topic")} name="title" minLength={2} maxLength={120} autoFocus /><Text label={t("day")} name="day" type="date" value={addDays(istDay(), 1)} />
      <Choice label={t("co_channel")} options={view.choices.map((c) => [c.channel, t(`ch_${c.channel}`)])} value={channel} onChange={setChannel} /><Choice key={channel} label={t("co_kind")} name="kind" options={kinds.map((k): [ContentKind, string] => [k, t(`co_${k}`)])} />
      {view.locales.length > 1 && <Choice label={t("co_language")} name="locale" options={view.locales.map((l): [Locale, string] => [l, LOCALE_NAMES[l]])} value={view.mainLocale} />}
      <div className="sm:col-span-2"><Area label={`${t("co_notes")} (${t("optional")})`} hint={t("co_notesHelp")} name="notes" rows={2} required={false} /></div>
      {channel === "website" && !view.ownDomain && <p className="font-semibold text-gold-ink sm:col-span-2">{t("co_needDomain")}</p>}</FormBox>
  );
}

function Piece({ ctx, p, view, make, tool }: { ctx: Ctx; p: ContentPiece; view: ContentView; make: boolean; tool: Tool }) {
  const { t, busy, run } = tool, [open, setOpen] = useState(false), [editing, setEditing] = useState(false), [why, setWhy] = useState<string | null>(null), [copied, setCopied] = useState(false);
  const id = ctx.tenantId, own = !ctx.agency, fixed = p.status === "cancelled" || (p.status === "published" && !p.page), site = p.page, waiting = p.status === "waiting", show = open && !!(p.body || p.photo), stale = p.problems.length > 0, version = [{ id: p.id, version: p.version }];
  const toggle = () => { if (!open && own && waiting && !p.opened) void run(() => api.openContent(id, p.id, p.version), "co_readNow"); setOpen(!open); };
  return (
    <li className={`panel grid gap-3 p-4 ${waiting ? "border-gold" : ""}`} data-testid="content-piece" data-locale={p.locale}><div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1"><div><p className="text-lg font-bold">{p.title}</p><p className="text-muted">{[t(`ch_${p.channel}`), t(`co_${p.kind}`), dayText(p.day, ctx.locale)].join(", ")}</p></div><span className="flex flex-wrap gap-2">{site?.live && p.status !== "published" && <Tag tone="good">{t("co_onSite")}</Tag>}<LanguageTag p={p} view={view} />{p.weekly && make && p.status === "draft" && <Tag>{t("co_weekly")}</Tag>}{p.late && <Tag tone="bad">{t("co_late")}</Tag>}<Tag tone={STATUS_TONE[p.status]}>{t(`co_${p.status}`)}</Tag></span></div>
      {p.decisionNote && <p><strong>{t("co_ownerSaid")}:</strong> {p.decisionNote}</p>}
      {show && !editing && <Look ctx={ctx} p={p} t={t} />}
      {p.readBy && make && <p className="text-muted">{t("co_readBy")}: {p.readBy}</p>}
      {p.approvedBy && <p className="text-muted">{t("co_approvedBy")}: {p.approvedBy}{p.approvedAt && `, ${when(p.approvedAt, ctx.locale)}`}</p>}
      {site?.live && <p className="text-muted"><a href={site.url} target="_blank" rel="noreferrer" className="break-all font-semibold text-brand underline">{site.url}</a>{p.status !== "published" && <>. {t("co_oldOnSite")}</>}</p>}
      {p.postedAt && (!site || p.status === "published") && <p className="text-muted">{t(site ? "co_onSite" : "co_published")}: {when(p.postedAt, ctx.locale)}{p.postedUrl && <>, <a href={p.postedUrl} target="_blank" rel="noreferrer" className="font-semibold text-brand underline">{t("co_postLink")}</a></>}</p>}
      {editing ? <Editor ctx={ctx} p={p} view={view} tool={tool} close={() => setEditing(false)} /> : <>
        {make && (show || p.status !== "waiting") && p.notReady.length > 0 && p.status !== "idea" && <Trouble p={p} t={t} />}
        {!make && stale && <p className="font-semibold text-bad">{t("co_changed")}</p>}
        {site && make && p.status === "approved" && !view.ownDomain && <p className="font-semibold text-gold-ink">{t("co_needDomain")}</p>}
        {make && p.notReady.length === 1 && p.notReady[0] === "reader" && !["cancelled", "published"].includes(p.status) && show && <Reader ctx={ctx} p={p} tool={tool} />}
        {canSend(p.channel, p.kind) && ["approved", "failed"].includes(p.status) && (open || p.sent?.state === "failed") && <Send ctx={ctx} p={p} view={view} tool={tool} />}
        {make && show && <Family ctx={ctx} p={p} view={view} tool={tool} />}
        {!site && (p.status === "approved" || (p.status === "failed" && p.approvedAt)) && open && p.sent?.state !== "sending" && <Pack ctx={ctx} p={p} stale={stale} copied={copied} setCopied={setCopied} tool={tool} />}
        {why !== null && <form className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.decideContent(id, version, false, why))) setWhy(null); }}><Field label={t("co_why")}>{(a) => <textarea {...a} rows={2} maxLength={500} value={why} autoFocus onChange={(e) => setWhy(e.target.value)} />}</Field><div className="flex gap-2"><button className="btn-main" disabled={busy}>{t("decline")}</button><button type="button" className="btn-quiet" onClick={() => setWhy(null)}>{t("cancel")}</button></div></form>}
        <div className="flex flex-wrap gap-2">
          {(p.body || p.photo) && !(waiting && own && open) && <button type="button" className={waiting && own ? "btn-main" : "btn-quiet"} aria-expanded={open} disabled={busy} onClick={toggle}>{t(open ? "co_close" : "co_open")}</button>}
          {own && waiting && open && why === null && <><button type="button" className="btn-main" disabled={busy || !p.opened || p.notReady.length > 0} onClick={() => void run(() => api.decideContent(id, version, true))}>{t("approve")}</button><button type="button" className="btn-quiet" disabled={busy || !p.opened} onClick={() => setWhy("")}>{t("decline")}</button></>}
          {make && !fixed && <button type="button" className="btn-quiet" disabled={busy} onClick={() => setEditing(true)}>{t("edit")}</button>}
          {make && p.status === "draft" && !p.notReady.length && <button type="button" className="btn-main" disabled={busy} onClick={() => void run(() => api.sendContent(id, p.id))}>{t("co_send")}</button>}
          {make && site && p.status === "approved" && !p.notReady.length && view.ownDomain && <button type="button" className="btn-main" disabled={busy} onClick={() => void run(() => api.publishContent(id, p.id))}>{t("co_publish")}</button>}
          {make && site?.live && <button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} onClick={() => void run(() => api.takeDownContent(id, p.id))}>{t("co_takeDown")}</button>}
          {make && !fixed && !site?.live && <button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} onClick={() => void run(() => api.cancelContent(id, p.id))}>{t("co_cancel")}</button>}</div></>}</li>
  );
}
/** The piece as people will see it, with the business's name above it. */
function Look({ ctx, p, t }: { ctx: Ctx; p: ContentPiece; t: Tool["t"] }) {
  return (
    <figure className={`w-full ${p.page ? "max-w-2xl" : "max-w-sm"} overflow-hidden rounded-xl border border-line bg-white`} data-testid="content-look"><figcaption className="border-b border-line px-4 py-2 text-sm font-semibold text-muted">{t(`ch_${p.channel}`)}, {dayText(p.day, ctx.locale)}</figcaption>
      {/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */}
      {p.photo && <img src={photoUrl(ctx, p)} alt={p.photo.alt} className="max-h-[28rem] w-full bg-tint object-contain" />}
      {/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */}
      {p.more.length > 0 && <div className="flex gap-1 overflow-x-auto p-1">{p.more.map((m) => <img key={m.id} src={photoUrl(ctx, p, m.id)} alt={m.alt} className="h-24 rounded" />)}</div>}
      {p.page ? <div lang={LANGUAGE_CODES[p.locale]} className="grid gap-3 break-words px-4 py-3"><p className="text-2xl font-bold">{p.title}</p><p className="text-muted">{p.page.description}</p>{p.page.author && <p className="text-muted">{t("co_author").split(/[.।]/)[0]}: {p.page.author}</p>}<Served p={p} t={t} /><PageBody text={p.page.shown} />{!!p.page.area?.facts.length && <ul className="list-disc pl-5">{p.page.area.facts.map((f) => <li key={f}>{f}</li>)}</ul>}</div> : <p lang={LANGUAGE_CODES[p.locale]} className="whitespace-pre-line break-words px-4 py-3">{p.body}</p>}</figure>
  );
}
/** How the business really serves the area, worked out from its outlets. */
const Served = ({ p, t }: { p: ContentPiece; t: Tool["t"] }) => (p.page?.service ? <p className="font-semibold">{p.page.area?.name}. {t(`sv_${p.page.service.how}`)} {p.page.service.outlet}, {p.page.service.km.toFixed(1)} km{p.page.service.feePaise !== null && `, ${formatPaise(p.page.service.feePaise)}`}</p> : null);
function Trouble({ p, t }: { p: ContentPiece; t: Tool["t"] }) {
  return (
    <div className="rounded-lg bg-bad-tint p-3" role="note"><p className="font-semibold text-bad">{t(p.status === "approved" ? "co_changed" : "co_fixFirst")}</p>
      <ul className="mt-1 list-disc pl-5">{p.notReady.filter((n) => n !== "facts").map((n) => <li key={n}>{t(`nr_${n as Exclude<typeof n, "facts">}`)}</li>)}{p.problems.map((x) => <li key={x.kind + x.found}><strong>{x.found}</strong>: {t(`pr_${x.kind}`)}</li>)}</ul></div>
  );
}
/** Everything needed to post by hand. The app itself never says that something was posted. */
function Pack({ ctx, p, stale, copied, setCopied, tool: { t, busy, run } }: { ctx: Ctx; p: ContentPiece; stale: boolean; copied: boolean; setCopied: (v: boolean) => void; tool: Tool }) {
  return (
    <form className="grid gap-3 rounded-lg bg-tint p-4" onSubmit={(e) => { e.preventDefault(); const url = str(new FormData(e.currentTarget), "url"); void run(() => api.postedContent(ctx.tenantId, p.id, url)); }}>{!p.sent && <p>{t("co_byYou")}</p>}
      {ctx.caps.includes("content.prepare") && <div className="grid gap-1"><p className="font-semibold">{t("co_link")}</p>{p.link ? <code className="select-all break-all rounded bg-white px-3 py-2">{p.link}</code> : <button type="button" className="btn-quiet justify-self-start" disabled={busy} onClick={() => void run(() => api.linkContent(ctx.tenantId, p.id))}>{t("co_makeLink")}</button>}<p className="text-muted">{t("co_linkHelp")}</p></div>}
      {!stale && <div className="flex flex-wrap gap-2"><button type="button" className="btn-main" onClick={() => void navigator.clipboard.writeText(p.body).then(() => setCopied(true)).catch(() => setCopied(false))}>{t(copied ? "copied" : "co_copy")}</button>{p.photo && <a className="btn-quiet" href={`${photoUrl(ctx, p)}&download`} download>{t("co_download")}</a>}{p.more.map((m, i) => <a key={m.id} className="btn-quiet" href={`${photoUrl(ctx, p, m.id)}&download`} download>{t("co_download")} {i + 2}</a>)}</div>}
      <Text label={`${t("co_postLink")} (${t("optional")})`} name="url" type="url" required={false} placeholder="https://" /><button className="btn-quiet justify-self-start" disabled={busy}>{t("co_markPosted")}</button></form>
  );
}
function Editor({ ctx, p, view, tool, close }: { ctx: Ctx; p: ContentPiece; view: ContentView; tool: Tool; close: () => void }) {
  const { t, busy, run } = tool, [channel, setChannel] = useState(p.channel), form = useRef<HTMLFormElement>(null), id = ctx.tenantId;
  // A page stays a page and a post stays a post; what a switch has turned off since stays visible for this piece.
  const site = p.page, choices = view.choices.filter((c) => (c.channel === "website") === !!site), channels = [...new Set([p.channel, ...choices.map((c) => c.channel)])], kinds = site ? [p.kind] : [...new Set([...(choices.find((c) => c.channel === channel)?.kinds ?? []), ...(channel === p.channel ? [p.kind] : [])])];
  const [pin, setPin] = useState<Point | null>(site?.area ?? null), start = pin ?? view.centre ?? { lat: 22.5726, lng: 88.3639 };
  const values = () => { const f = new FormData(form.current!), area = str(f, "areaName"); return { ...(channel === "google" && { linkTarget: str(f, "linkTarget") }), ...(site && { description: str(f, "description"), ...(!site.everLive && { slug: str(f, "slug") }), ...(p.kind === "article" && { author: str(f, "author") }), ...(p.kind === "area" && area && { area: { name: area, ...(pin ?? start), facts: str(f, "facts").split("\n").map((x) => x.trim()).filter(Boolean) } }) }), title: str(f, "title"), channel, kind: str(f, "kind"), day: str(f, "day"), notes: str(f, "notes"), body: str(f, "body") }; };
  return (
    <div className="grid gap-5 border-t border-line pt-4 lg:grid-cols-[3fr_2fr]">
      <div className="grid content-start gap-4"><form ref={form} className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api.editContent(id, p.id, values()))) close(); }}>
        {(p.status === "approved" || p.status === "published") && <p className="font-semibold text-gold-ink sm:col-span-2">{t("co_again")}</p>}
        <Text label={t(site ? "co_pageTitle" : "co_topic")} name="title" value={p.title} minLength={2} maxLength={120} /><Text label={t("day")} name="day" type="date" value={p.day} />
        <Choice label={t("co_channel")} options={channels.map((c) => [c, t(`ch_${c}`)])} value={channel} onChange={setChannel} /><Choice key={channel} label={t("co_kind")} name="kind" options={kinds.map((k): [ContentKind, string] => [k, t(`co_${k}`)])} value={kinds.includes(p.kind) ? p.kind : kinds[0]!} />
        {site && <><div className="sm:col-span-2"><Area key={site.description} label={t("co_description")} hint={t("co_descriptionHelp")} name="description" value={site.description} rows={2} maxLength={160} required={false} /></div>
          {!site.everLive ? <Text label={t("co_address")} name="slug" value={site.slug} maxLength={70} /> : <p><span className="font-semibold">{t("co_address")}</span><br />{site.slug}</p>}{p.kind === "article" && <Text label={t("co_author")} name="author" value={site.author} maxLength={80} required={false} />}</>}
        {site && p.kind === "area" && <><Text label={t("co_areaName")} name="areaName" value={site.area?.name ?? ""} minLength={2} maxLength={80} />
          <div className="grid gap-2 sm:col-span-2"><p className="font-semibold">{t("co_areaPin")}</p><PinMap start={start} focus={null} label={t("co_areaPin")} onMove={setPin} /><Served p={p} t={t} /></div>
          <div className="sm:col-span-2"><Area label={t("co_areaFacts")} hint={t("co_areaFactsHelp")} name="facts" value={site.area?.facts.join("\n") ?? ""} rows={4} maxLength={2400} required={false} /></div></>}
        {channel === "google" && <Choice label={t("linkTarget")} name="linkTarget" options={(["site", "order", "book"] as const).map((k) => [k, t(`lt_${k}`)])} value={p.linkTarget} />}
        <div className="sm:col-span-2"><Area label={`${t("co_notes")} (${t("optional")})`} hint={t("co_notesHelp")} name="notes" value={p.notes} rows={2} required={false} /></div>
        <div className="sm:col-span-2"><Area key={p.version} label={t("co_caption")} hint={!view.canWrite ? t("co_byHand") : !view.budgetLeft ? t("co_budgetUsed") : p.body ? t("co_replaces") : undefined} name="body" value={p.body} rows={site ? 18 : 8} maxLength={CHANNEL_RULES[channel].most} required={false} /></div>
        {site && <p className="text-muted sm:col-span-2">{t("co_pageHelp")}</p>}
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
  const id = ctx.tenantId, many = canSend(p.channel, p.kind) && p.channel !== "google" && !!p.photo && p.more.length + 1 < MOST_PHOTOS, [more, setMore] = useState(false), add = more && many;
  return (
    <section className="grid gap-3 border-t border-line pt-4"><h4 className="font-bold">{t("co_photo")}</h4>
      {/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */}
      {p.photo && <div className="flex items-end gap-3"><img src={photoUrl(ctx, p)} alt={p.photo.alt} className="h-32 rounded-lg" /><button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} onClick={() => void run(() => api.dropContentPhoto(id, p.id, p.photo!.id))}>{t("remove")}</button></div>}
      {/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */}
      {p.more.length > 0 && <ul className="flex flex-wrap gap-3">{p.more.map((m) => <li key={m.id} className="grid gap-1"><img src={photoUrl(ctx, p, m.id)} alt={m.alt} className="h-20 rounded-lg" /><button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} aria-label={`${t("remove")}: ${m.alt}`} onClick={() => void run(() => api.dropContentPhoto(id, p.id, m.id))}>{t("remove")}</button></li>)}</ul>}
      {many && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} className="size-5 shrink-0" />{t("co_morePhotos")}</label>}
      {view.library.length > 0 && <><p className="font-semibold">{t("ph_fromClient")}</p><div className="flex flex-wrap gap-2">{view.library.map((m) => <button key={m.id} type="button" disabled={busy} className="grid gap-1 rounded-lg border border-line p-1 text-sm" onClick={() => void run(() => api.contentPhoto(id, p.id, { photoId: m.id, more: add }))}><Shared ctx={ctx} photo={m} className="h-20 rounded" />{m.label}</button>)}</div></>}
      {/* eslint-disable-next-line @next/next/no-img-element -- already small and in WebP */}
      {view.photos.length > 0 && <><p className="font-semibold">{t("co_sitePhoto")}</p><div className="flex flex-wrap gap-2">{view.photos.map((m) => <button key={m.id} type="button" disabled={busy} className="rounded-lg border border-line p-1" onClick={() => void run(() => api.contentPhoto(id, p.id, { mediaId: m.id, more: add }))}><img src={`/api/v1/media/${m.id}`} alt={m.alt} className="h-16 rounded" /></button>)}</div></>}
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const el = e.currentTarget, f = new FormData(el), file = f.get("file") as File; void run(async () => { await api.contentPhoto(id, p.id, { data: await fileData(file), alt: str(f, "alt"), more: add }); el.reset(); }); }}>
        <Field label={t("co_photo")}>{(a) => <input {...a} name="file" type="file" accept="image/jpeg,image/png,image/webp" required />}</Field><Text label={t("co_photoAlt")} name="alt" minLength={2} maxLength={160} /><button className="btn-quiet justify-self-start" disabled={busy}>{t("co_addPhoto")}</button></form></section>
  );
}
/* eslint-disable-next-line @next/next/no-img-element -- private picture, served by our own API */
const Shared = ({ ctx, photo, className }: { ctx: Ctx; photo: SharedPhoto; className: string }) => <img src={`/api/v1/tenants/${ctx.tenantId}/content/photos/${photo.id}`} alt={photo.alt} loading="lazy" className={className} />;
/** This week's short list, the form to send a photo with permission, and what was sent (ORG-10). */
function Library({ ctx, view, tool: { t, busy, run } }: { ctx: Ctx; view: ContentView; tool: Tool }) {
  const id = ctx.tenantId, [form, setForm] = useState<{ kind: PhotoLabel; label: string } | null>(null), [people, setPeople] = useState(false), names = form && form.kind !== "other" ? view.labels[form.kind] : [];
  const start = (kind: PhotoLabel, label = "") => { setPeople(false); setForm({ kind, label: label || (kind === "other" ? "" : view.labels[kind][0] ?? "") }); };
  return (
    <section className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t(ctx.agency ? "ph_fromClient" : "ph_title")}</h2>{view.canShare && !form && <button type="button" className="btn-quiet" onClick={() => start("item")}>{t("ph_send")}</button>}</div>
      {view.canShare && view.ask.length > 0 && !form && <div className="panel grid gap-2 border-gold p-4"><p className="font-semibold">{t("ph_ask")}</p><div className="flex flex-wrap gap-2">{view.ask.map((w) => <button key={w.kind + w.label} type="button" className="btn-quiet" onClick={() => start(w.kind, w.label)}>{w.label}</button>)}</div></div>}
      {form && <FormBox t={t} busy={busy} submit={t("ph_send")} close={() => setForm(null)} onSubmit={async (f) => { if (await run(async () => { await api.sharePhoto(id, { data: await fileData(f.get("file") as File), alt: str(f, "alt"), kind: form.kind, label: form.label, permission: f.has("permission"), hasPeople: people, peopleAgreed: f.has("peopleAgreed") }); })) setForm(null); }}>
        <Choice label={t("ph_of")} options={PHOTO_LABELS.filter((k) => k === "other" || view.labels[k].length).map((k) => [k, t(`ph_${k}`)])} value={form.kind} onChange={(k) => start(k)} />
        {names.length > 0 && <Choice key={form.kind} label={t("ph_which")} options={names.map((n): [string, string] => [n, n])} value={form.label} onChange={(label) => setForm({ ...form, label })} />}
        <Field label={t("ph_choose")}>{(a) => <input {...a} name="file" type="file" accept="image/jpeg,image/png,image/webp" required />}</Field><Text label={t("co_photoAlt")} name="alt" minLength={2} maxLength={160} />
        <div className="grid gap-2 sm:col-span-2"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="permission" required className="size-5 shrink-0" />{t("ph_permission")}</label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={people} onChange={(e) => setPeople(e.target.checked)} className="size-5 shrink-0" />{t("ph_people")}</label>
          {people && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="peopleAgreed" required className="size-5 shrink-0" />{t("ph_agreed")}</label>}<p className="text-muted">{t("ph_private")}</p></div></FormBox>}
      {view.library.length === 0 ? <Empty>{t("ph_none")}</Empty> : <ul className="flex flex-wrap gap-3">{view.library.map((m) => <li key={m.id} className="panel grid w-40 content-start gap-1 p-2 text-sm" data-testid="shared-photo"><Shared ctx={ctx} photo={m} className="h-28 w-full rounded object-cover" /><strong>{m.label || t("ph_other")}</strong><span className="text-muted">{when(m.at, ctx.locale)}</span>{m.inUse ? <span>{t("ph_inUse")}</span> : view.canShare && <button type="button" className="btn text-bad underline underline-offset-4" disabled={busy} onClick={() => void run(() => api.removePhoto(id, m.id))}>{t("remove")}</button>}</li>)}</ul>}
    </section>
  );
}
