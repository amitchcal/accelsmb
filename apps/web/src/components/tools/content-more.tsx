"use client";
import { useState } from "react";
import { CONTENT_CHANNELS, LANGUAGE_CODES, LOCALES, LOCALE_NAMES, SUBJECTS, addDays, dayText, istDay, topicTitle, type ContentChannel, type ContentPiece, type ContentView, type Locale, type SearchView, type Subject, type Topic } from "@accelsmb/core";
import { api } from "@/components/client";
import { Choice, Empty, FormBox, Tag, Text, str, useTool, type Ctx } from "./kit";
import type { Tool } from "./content";

/** The same idea in other places and languages, each a piece of its own (ORG-12, ORG-14). */
export function Family({ ctx, p, view, tool: { t, busy, run } }: { ctx: Ctx; p: ContentPiece; view: ContentView; tool: Tool }) {
  const site = p.channel === "website", places = CONTENT_CHANNELS.filter((c) => (c === "website") === site && (c === p.channel || view.choices.some((x) => x.channel === c)));
  const [channel, setChannel] = useState<ContentChannel>(places.find((c) => c !== p.channel) ?? p.channel), [locale, setLocale] = useState<Locale>(site ? view.locales.find((l) => l !== p.locale) ?? p.locale : p.locale);
  const taken = [p, ...p.family].some((x) => x.channel === channel && x.locale === locale);
  if (places.length < 2 && view.locales.length < 2 && !p.family.length) return null;
  return (
    <section className="grid gap-3 border-t border-line pt-4"><h4 className="font-bold">{t("co_family")}</h4><p className="text-muted">{t("co_familyHelp")}</p>
      {p.family.length > 0 && <ul className="flex flex-wrap gap-2">{p.family.map((x) => <li key={x.id} className="rounded-lg border border-line px-3 py-2">{t(`ch_${x.channel}`)}, {LOCALE_NAMES[x.locale]}: {t(`co_${x.status}`)}</li>)}</ul>}
      {p.status !== "cancelled" && (places.length > 1 || view.locales.length > 1) && <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run(() => api.copyContent(ctx.tenantId, p.id, { channel, locale })); }}>
        {places.length > 1 && <Choice label={t("co_channel")} options={places.map((c) => [c, t(`ch_${c}`)])} value={channel} onChange={setChannel} />}
        {view.locales.length > 1 && <Choice label={t("co_language")} options={view.locales.map((l) => [l, LOCALE_NAMES[l]])} value={locale} onChange={setLocale} />}
        <button className="btn-quiet" disabled={busy || taken}>{t("co_copyTo")}</button></form>}</section>
  );
}
/** The last step before the client: a person who reads the language says that the words are right. */
export function Reader({ ctx, p, tool: { t, busy, run } }: { ctx: Ctx; p: ContentPiece; tool: Tool }) {
  return (
    <form className="grid gap-3 rounded-lg bg-gold-tint p-4" onSubmit={(e) => { e.preventDefault(); const name = str(new FormData(e.currentTarget), "reader"); void run(() => api.readContent(ctx.tenantId, p.id, p.version, name)); }}>
      <p lang={LANGUAGE_CODES[p.locale]} className="font-semibold">{LOCALE_NAMES[p.locale]}</p><Text label={t("co_reader")} hint={t("co_readerHelp")} name="reader" minLength={2} maxLength={80} /><button className="btn-main justify-self-start" disabled={busy}>{t("co_readDone")}</button></form>
  );
}
/** Sends an approved post to the client's connected page, and says what truly happened (ORG-11, ORG-12). */
export function Send({ ctx, p, view, tool: { t, busy, run } }: { ctx: Ctx; p: ContentPiece; view: ContentView; tool: Tool }) {
  const link = view.connected[p.channel], real = link === "ok", may = ctx.caps.includes("content.prepare") && !p.notReady.length && p.sent?.state !== "sending" && (real || (view.practice && !link));
  return (
    <div className="grid gap-2">{p.sent?.state === "sending" && <p className="font-semibold">{t("co_sending")}</p>}{p.sent?.state === "test" && <p className="font-semibold text-gold-ink">{t("co_tried")}</p>}
      {p.sent?.state === "failed" && <p className="font-semibold text-bad">{t("co_notSent")}: {p.sent.error} {t("co_byHandNow")}</p>}{link === "again" && <p className="font-semibold text-bad">{t("co_connectAgain")}</p>}
      {real && view.settings?.autoPost && p.status === "approved" && !p.sent && p.day >= addDays(istDay(), -1) && <p>{t("co_autoOn")}</p>}
      {may && <button type="button" className={real ? "btn-main justify-self-start" : "btn-quiet justify-self-start"} disabled={busy} onClick={() => void run(async () => { await api.pushContent(ctx.tenantId, p.id); }, "co_pushSaved")}>{t(!real ? "co_pushPractice" : p.sent ? "co_pushAgain" : "co_pushNow")}</button>}</div>
  );
}

export function Settings({ ctx, view, tool: { t, busy, run } }: { ctx: Ctx; view: ContentView; tool: Tool }) {
  const s = view.settings!, box = "flex min-h-11 items-center gap-3";
  return (
    <details className="panel p-4"><summary className="min-h-11 cursor-pointer text-xl font-bold">{t("cs_title")}</summary>
      <form className="mt-3 grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(() => api.saveContentSettings(ctx.tenantId, { locales: LOCALES.filter((l) => f.has(`l_${l}`)), autoPost: f.has("auto"), reviewerId: str(f, "reviewer") || null, reviewerTitle: str(f, "reviewerTitle") })); }}>
        <fieldset><legend className="font-semibold">{t("cs_languages")}</legend><div className="flex flex-wrap gap-x-6">{LOCALES.map((l) => <label key={l} className={box}><input type="checkbox" name={`l_${l}`} defaultChecked={view.locales.includes(l)} disabled={l === view.mainLocale} className="size-5 shrink-0" />{LOCALE_NAMES[l]}{l === view.mainLocale && ` (${t("cs_main")})`}</label>)}</div></fieldset>
        <label className={box}><input type="checkbox" name="auto" defaultChecked={s.autoPost} className="size-5 shrink-0" />{t("cs_auto")}</label>
        {s.health && <div className="grid gap-4 sm:grid-cols-2"><Choice label={t("cs_reviewer")} name="reviewer" value={s.reviewerId ?? ""} options={[["", t("cs_nobody")], ...s.people.map((x): [string, string] => [x.id, x.name])]} /><Text label={t("cs_reviewerTitle")} name="reviewerTitle" value={s.reviewerTitle} maxLength={120} required={false} /></div>}
        <button className="btn-main justify-self-start" disabled={busy}>{t("save")}</button></form></details>
  );
}

const isSubject = (k: string): k is Subject => (SUBJECTS as readonly string[]).includes(k);
/** What customers ask about, with no person in it, and one step to plan an answer (ORG-16). */
export function Topics({ ctx, view, tool }: { ctx: Ctx; view: ContentView; tool: Tool }) {
  const { t, data, note } = useTool(ctx, () => api.contentTopics(ctx.tenantId), [ctx.tenantId]), [plan, setPlan] = useState<Topic | null>(null), name = (x: Topic) => (x.kind === "subject" && isSubject(x.key) ? t(`tp_${x.key}`) : x.key);
  const [channel, setChannel] = useState<ContentChannel>(view.choices.some((c) => c.channel === "website") ? "website" : view.choices[0]?.channel ?? "facebook");
  return (
    <details className="panel p-4"><summary className="min-h-11 cursor-pointer text-xl font-bold">{t("co_topics")}</summary><div className="mt-3 grid gap-3"><p className="text-muted">{t("co_topicsHelp")}</p>{note && <p className="font-semibold text-bad">{note.text}</p>}
      {data?.length === 0 && <Empty>{t("co_topicsNone")}</Empty>}
      <ul className="divide-y divide-line">{data?.map((x) => <li key={x.kind + x.key} className="grid gap-2 py-3" data-testid="topic"><div className="flex flex-wrap items-center justify-between gap-3"><p><strong>{name(x)}</strong> <span className="text-muted">{x.people} {t("co_people")}</span></p>{view.choices.length > 0 && plan !== x && <button type="button" className="btn-quiet" aria-label={`${t("co_planThis")}: ${name(x)}`} onClick={() => setPlan(x)}>{t("co_planThis")}</button>}</div>
        {x.words.length > 0 && <p className="text-muted">{t("co_words")}: {x.words.join(", ")}</p>}
        {plan === x && <FormBox t={t} busy={tool.busy} submit={t("save")} close={() => setPlan(null)} onSubmit={async (f) => { const kinds = view.choices.find((c) => c.channel === channel)!.kinds; if (await tool.run(() => api.addContent(ctx.tenantId, { title: str(f, "title"), channel, kind: kinds[0], day: str(f, "day"), locale: view.mainLocale }))) setPlan(null); }}>
          <Text label={t("co_topic")} name="title" value={topicTitle(x, view.mainLocale)} minLength={2} maxLength={120} /><Text label={t("day")} name="day" type="date" value={addDays(istDay(), 3)} /><Choice label={t("co_channel")} options={view.choices.map((c) => [c.channel, t(`ch_${c.channel}`)])} value={channel} onChange={setChannel} /></FormBox>}</li>)}</ul></div></details>
  );
}

/** What Google Search showed, page by page (ORG-13). */
export function Search({ ctx }: { ctx: Ctx }) {
  const { t, data, note } = useTool<SearchView>(ctx, () => api.contentSearch(ctx.tenantId), [ctx.tenantId]), low = data?.pages.filter((p) => p.low) ?? [], cell = "p-3 text-right tabular-nums", title = (p: SearchView["pages"][number]) => p.title || (p.path === "/" ? t("se_home") : p.path);
  return (
    <section className="grid gap-3"><h2 className="text-xl font-bold">{t("se_title")}</h2>{note && <p className="font-semibold text-bad">{note.text}</p>}
      {data && <>{data.practice && data.pages.length > 0 && <p className="rounded-lg bg-gold-tint p-3 font-semibold text-gold-ink" role="note">{t("se_practice")}</p>}{data.problem && <p className="font-semibold text-bad">{data.problem}</p>}
        {data.pages.length === 0 ? <Empty>{t(data.connected || data.practice ? "se_none" : "se_connect")}</Empty> : <>
          <p>{t("se_latest")}: <strong>{dayText(data.latest!, ctx.locale)}</strong>. {t("se_views")}: <strong>{data.views}</strong>. {t("se_clicks")}: <strong>{data.clicks}</strong>. <span className="text-muted">{t("se_late")}</span></p>
          {low.length > 0 && <div className="rounded-lg border border-gold p-4"><p className="font-semibold">{t("se_low")}</p><p className="text-muted">{t("se_lowHelp")}</p><ul className="mt-1 list-disc pl-5">{low.map((p) => <li key={p.path}>{title(p)}: {p.views} / {p.clicks}</li>)}</ul></div>}
          <div className="panel overflow-x-auto"><table className="w-full min-w-[42rem]"><thead><tr className="border-b border-line text-left align-bottom"><th scope="col" className="p-3">{t("se_page")}</th><th scope="col" className="p-3">{t("se_words")}</th>{(["se_views", "se_clicks", "se_position"] as const).map((k) => <th key={k} scope="col" className="p-3 text-right">{t(k)}</th>)}</tr></thead>
            <tbody>{data.pages.map((p) => <tr key={p.path} className="border-b border-line align-top last:border-0"><th scope="row" className="p-3 text-left">{title(p)}</th><td className="p-3 text-muted">{p.words.map((w) => `${w.word} (${w.views})`).join(", ")}</td><td className={cell}>{p.views}</td><td className={cell}>{p.clicks}</td><td className={cell}>{p.position.toFixed(1)}</td></tr>)}</tbody></table></div></>}</>}</section>
  );
}
export const LanguageTag = ({ p, view }: { p: ContentPiece; view: ContentView }) => (view.locales.length > 1 || p.locale !== view.mainLocale ? <Tag>{LOCALE_NAMES[p.locale]}</Tag> : null);
