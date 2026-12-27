"use client";
import { useState } from "react";
import { DAYS, FIGURES, SEARCH_PLACES, SWITCH_GROUPS, SWITCH_NEEDS, better, dayName, formatPaise, rupeesToPaise, type Details, type Figure, type Figures } from "@accelsmb/core";
import { Field, Switch, api } from "@/components/client";
import { Area, Choice, Empty, FormBox, Page, Tag, Text, orNull, str, useTool, type Ctx } from "./kit";

export const figureText = (f: Figure, v: number | undefined) => (v === undefined ? "–" : f === "salesPaise" ? formatPaise(v) : v.toLocaleString("en-IN"));
export const readFigures = (f: FormData, prefix: string): Figures => Object.fromEntries(FIGURES.flatMap((k) => { const v = str(f, `${prefix}${k}`); return v === "" ? [] : [[k, k === "salesPaise" ? rupeesToPaise(Number(v)) : Number(v)]]; }));

/** What was, what is, and what we aim for (GET-04). */
export function Growth({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run, reload } = useTool(ctx, () => api.growthView(ctx.tenantId), [ctx.tenantId]), [editing, setEditing] = useState(false);
  const now = data?.months.find((m) => !m.complete), full = data?.months.find((m) => m.complete), empty = data && !Object.keys(data.before).length;
  const steps = data && ([["fu_visits", data.funnel.visits], ["fu_enquiries", data.funnel.enquiries], ["fu_customers", data.funnel.customers], ["fu_repeat", data.funnel.repeat]] as const), top = Math.max(1, ...(steps ?? []).map(([, n]) => n));
  return (
    <Page title={t("growthTitle")} note={note} loading={!data} t={t} action={<button type="button" className="btn-quiet" onClick={() => setEditing(!editing)}>{t("editBefore")}</button>}>{data && <>
      <p className="text-muted">{t("growthHelp")}</p>
      {empty && !editing && <Empty>{t("noBefore")}</Empty>}
      {editing && <FormBox t={t} busy={busy} submit={t("save")} close={() => setEditing(false)} onSubmit={async (f) => { if (await run(() => api.saveBaseline(ctx.tenantId, { figures: readFigures(f, "b_"), targets: readFigures(f, "g_") }))) { setEditing(false); await reload(); } }}>
        <p className="text-muted sm:col-span-2">{t("leaveUnknown")}</p>
        {FIGURES.map((k) => <fieldset key={k} className="grid grid-cols-2 gap-3 sm:col-span-2"><legend className="mb-1 font-bold">{t(`fig_${k}`)}{k === "salesPaise" ? " (₹)" : ""}</legend>
          {([["b_", "beforeStart", data.before], ["g_", "target", data.targets]] as const).map(([p, l, v]) => <Text key={p} name={`${p}${k}`} label={t(l)} type="number" min={0} step={k === "salesPaise" ? "0.01" : "1"} required={false} value={v[k] === undefined ? undefined : k === "salesPaise" ? v[k]! / 100 : v[k]} />)}</fieldset>)}</FormBox>}
      <ul className="grid gap-3">{FIGURES.map((k) => { const was = data.before[k], is = full?.figures[k], up = was === undefined || is === undefined ? 0 : better(k, was, is); return (
        <li key={k} className="panel p-4"><h2 className="font-bold">{t(`fig_${k}`)}</h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            <div><dt className="text-sm text-muted">{t("beforeStart")}</dt><dd className="text-xl font-bold tabular-nums">{figureText(k, was)}</dd></div>
            <div><dt className="text-sm text-muted">{t("fullMonth")}</dt><dd className={`text-xl font-bold tabular-nums ${up > 0 ? "text-brand" : up < 0 ? "text-bad" : ""}`}>{figureText(k, is)}{up !== 0 && <span aria-hidden> {is! > was! ? "▲" : "▼"}</span>}</dd></div>
            <div><dt className="text-sm text-muted">{t("thisMonth")}, {t("soFar")}</dt><dd className="text-xl font-bold tabular-nums">{figureText(k, now?.figures[k])}</dd></div>
            <div><dt className="text-sm text-muted">{t("target")}</dt><dd className="text-xl tabular-nums">{figureText(k, data.targets[k])}</dd></div></dl></li>); })}</ul>
      {!full && <p className="text-muted">{t("noFullMonth")}</p>}
      <section className="panel p-5"><h2 className="text-xl font-bold">{t("funnelTitle")}</h2>
        <dl className="mt-3 grid gap-3">{steps!.map(([k, n]) => <div key={k}><div className="flex justify-between gap-3"><dt>{t(k)}</dt><dd className="font-bold tabular-nums">{n.toLocaleString("en-IN")}</dd></div><div aria-hidden className="mt-1 h-2 rounded bg-tint"><div className="h-2 rounded bg-brand" style={{ width: `${(n / top) * 100}%` }} /></div></div>)}</dl></section>
      <section className="panel p-5"><h2 className="text-xl font-bold">{t("sourcesTitle")}</h2><p className="text-muted">{t("last30")}</p>
        {!data.sources.length ? <p className="mt-2">{t("noSources")}</p> : <ul className="mt-2 divide-y divide-line">{data.sources.map((s) => <li key={s.medium} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3"><span className="font-semibold">{t(s.medium === "unknown" ? "m_other" : `m_${s.medium}`)}</span><span className="tabular-nums">{s.visits} {t("visits").toLowerCase()}, {s.enquiries} {t("fu_enquiries").toLowerCase()}, <strong>{formatPaise(s.salesPaise)}</strong></span></li>)}</ul>}</section>
    </>}</Page>
  );
}

function DetailsForm({ ctx, value, done, close }: { ctx: Ctx; value: Details; done: () => void; close: () => void }) {
  const { t, busy, note, run } = useTool(ctx, async () => null, []), [hours, setHours] = useState(value.hours);
  return (<><p role="status" className="font-semibold text-bad empty:hidden">{note && !note.ok ? note.text : ""}</p>
    <FormBox t={t} busy={busy} submit={t("save")} close={close} onSubmit={async (f) => { if (await run(() => api.saveDetails(ctx.tenantId, { phone: str(f, "phone"), whatsapp: str(f, "whatsapp"), email: str(f, "email"), address: str(f, "address"), city: str(f, "city"), areas: str(f, "areas").split(",").map((a) => a.trim()).filter(Boolean), about: str(f, "about"), mapsUrl: str(f, "mapsUrl"), googleReviewUrl: str(f, "googleReviewUrl"), hours }))) done(); }}>
      <p className="text-muted sm:col-span-2">{t("detailsShown")}</p>
      <Text name="phone" label={t("phone")} type="tel" value={value.phone} required={false} /><Text name="whatsapp" label={t("whatsappNumber")} type="tel" value={value.whatsapp} required={false} />
      <Text name="address" label={t("address")} value={value.address} required={false} /><Text name="city" label={t("city")} value={value.city} required={false} />
      <Text name="email" label={t("email")} type="email" value={value.email} required={false} /><Text name="areas" label={t("areasServed")} value={value.areas.join(", ")} required={false} />
      <Text name="mapsUrl" label={t("mapsLink")} type="url" value={value.mapsUrl} required={false} /><Text name="googleReviewUrl" label={t("reviewLink")} type="url" value={value.googleReviewUrl} required={false} />
      <div className="sm:col-span-2"><Area name="about" label={t("aboutYou")} value={value.about} rows={4} required={false} /></div>
      <fieldset className="grid gap-2 sm:col-span-2"><legend className="font-semibold">{t("openingHours")}</legend>{DAYS.map((d) => { const h = hours[d], name = dayName(ctx.locale, d); return (
        <div key={d} className="flex flex-wrap items-center gap-2"><span className="w-24">{name}</span><Switch on={!!h} label={`${name}: ${t("openingHours")}`} onChange={(on) => setHours({ ...hours, [d]: on ? { open: "10:00", close: "21:00" } : null })} />
          {h ? <><input type="time" className="field w-32" aria-label={`${name}: ${t("opensAt")}`} value={h.open} onChange={(e) => setHours({ ...hours, [d]: { ...h, open: e.target.value } })} /><input type="time" className="field w-32" aria-label={`${name}: ${t("closesAt")}`} value={h.close} onChange={(e) => setHours({ ...hours, [d]: { ...h, close: e.target.value } })} /></> : <span className="text-muted">{h === null ? t("closedDay") : "–"}</span>}</div>); })}</fieldset>
    </FormBox></>);
}
/** What helps people nearby, search engines and AI assistants find this business (GET-01 to GET-03). */
export function Discovery({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run, reload } = useTool(ctx, () => api.discovery(ctx.tenantId), [ctx.tenantId]), [open, setOpen] = useState<"details" | "look" | null>(null), [asked, setAsked] = useState(""), [found, setFound] = useState("yes");
  const missing = data?.checks.filter((c) => !c.ok) ?? [], ready = data?.checks.filter((c) => c.ok) ?? [];
  return (
    <Page title={t("sw_discovery")} note={note} loading={!data} t={t} action={data?.url ? <a className="btn-quiet" href={data.url} target="_blank" rel="noreferrer">{t("openSite")}</a> : undefined}>{data && <>
      <p className="text-muted">{t("discoveryHelp")}</p>
      {missing.length > 0 && <section className="panel p-5"><h2 className="text-xl font-bold">{t("toFix")} ({missing.length})</h2><ul className="mt-2 divide-y divide-line">{missing.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><span>{t(`dc_${c.id}`)}</span><Tag tone={c.by === "owner" ? "wait" : "plain"}>{t(c.by === "owner" ? "byYou" : "byTeam")}</Tag></li>)}</ul></section>}
      <section className="panel p-5"><h2 className="text-xl font-bold">{t("checksDone")} ({ready.length})</h2><ul className="mt-2 grid gap-1">{ready.map((c) => <li key={c.id} className="flex gap-2"><span aria-hidden className="font-bold text-brand">✓</span>{t(`dc_${c.id}`)}</li>)}</ul></section>
      <div className="flex flex-wrap gap-3"><button type="button" aria-expanded={open === "details"} className="btn-main" onClick={() => setOpen(open === "details" ? null : "details")}>{t("yourDetails")}</button><button type="button" aria-expanded={open === "look"} className="btn-main" onClick={() => setOpen(open === "look" ? null : "look")}>{t("lookUp")}</button></div>
      {open === "details" && <DetailsForm ctx={ctx} value={data.details} close={() => setOpen(null)} done={() => { setOpen(null); void reload(); }} />}
      {open === "look" && <><p>{t("lookHelp")}</p><ul className="flex flex-wrap gap-2">{data.questions.map((q) => <li key={q}><button type="button" aria-pressed={asked === q} className={asked === q ? "btn-main" : "btn-quiet"} onClick={() => setAsked(q)}>{q}</button></li>)}</ul>
        <FormBox t={t} busy={busy} submit={t("saveLook")} close={() => setOpen(null)} onSubmit={async (f) => { const place = orNull(f, "position"); if (await run(() => api.addSearchCheck(ctx.tenantId, { place: f.get("place"), question: asked, found: found === "yes", position: found === "yes" && place ? Number(place) : null, note: str(f, "note") }))) { setOpen(null); setAsked(""); await reload(); } }}>
          <Field label={t("questionAsked")}>{(p) => <input {...p} value={asked} onChange={(e) => setAsked(e.target.value)} required minLength={3} maxLength={200} />}</Field>
          <Choice name="place" label={t("whereLooked")} options={SEARCH_PLACES.map((p) => [p, t(`sp_${p}`)])} />
          <Choice label={t("wereYouThere")} options={[["yes", t("wasFound")], ["no", t("notFoundThere")]]} value={found} onChange={setFound} />
          {found === "yes" && <Text name="position" label={t("atPlace")} type="number" min={1} max={100} required={false} />}
          <Text name="note" label={`${t("notes")} (${t("optional")})`} required={false} maxLength={500} /></FormBox></>}
      {data.searches.length > 0 && <section className="panel p-5"><h2 className="text-xl font-bold">{t("lookUp")}: {t("history")}</h2><ul className="mt-2 divide-y divide-line">{data.searches.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><span><strong>{s.question}</strong><br /><span className="text-muted">{t(`sp_${s.place}`)}, {s.checkedOn}{s.note && `. ${s.note}`}</span></span><Tag tone={s.found ? "good" : "bad"}>{s.found ? `${t("wasFound")}${s.position ? ` (${s.position})` : ""}` : t("notFoundThere")}</Tag></li>)}</ul></section>}
      <section className="panel p-5"><h2 className="text-xl font-bold">{t("arrivals")}</h2><p className="text-muted">{t("arrivalsHelp")}</p>
        {!data.visits.length ? <p className="mt-2">{t("noSources")}</p> : <table className="mt-3 w-full"><thead><tr className="text-left text-sm text-muted"><th className="py-1 font-normal"><span className="sr-only">{t("linkMedium")}</span></th><th className="py-1 text-right font-normal">{t("daysBefore")}</th><th className="py-1 text-right font-normal">{t("last30")}</th></tr></thead><tbody>{data.visits.map((v) => <tr key={v.medium} className="border-t border-line"><td className="py-2">{t(`m_${v.medium}`)}</td><td className="py-2 text-right tabular-nums">{v.before}</td><td className="py-2 text-right font-bold tabular-nums">{v.now}</td></tr>)}</tbody></table>}</section>
      {data.site.first && data.site.last && <section className="panel p-5"><h2 className="text-xl font-bold">{t("siteScore")}</h2><dl className="mt-2 grid grid-cols-2 gap-4">{([["firstCheck", data.site.first], ["lastCheck", data.site.last]] as const).map(([k, v]) => <div key={k}><dt className="text-muted">{t(k)}, {v.at.slice(0, 10)}</dt><dd className="text-3xl font-bold tabular-nums">{v.score}<span className="text-lg font-normal"> / 100</span></dd></div>)}</dl></section>}
    </>}</Page>
  );
}

/** What is switched on, what else exists, and a way to ask for it (OWN-03). */
export function Features({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run, reload } = useTool(ctx, () => api.switches(ctx.tenantId), [ctx.tenantId]);
  return (
    <Page title={t("featuresTitle")} note={note} loading={!data} t={t}>{data && <><p className="text-muted">{t("featuresHelp")}</p>
      {SWITCH_GROUPS.map((g) => <section key={g.id} className="panel p-5"><h2 className="text-xl font-bold">{t(`swg_${g.id}`)}</h2><ul className="mt-2 divide-y divide-line">{g.keys.map((k) => { const on = data.on.includes(k), needs = SWITCH_NEEDS[k]; return (
        <li key={k} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 flex-1 basis-56"><p className="font-semibold">{t(`sw_${k}`)}</p><p className="text-muted">{t(`swh_${k}`)}</p>{!on && needs && !data.on.includes(needs) && <p className="text-sm">{t("needsOther")} {t(`sw_${needs}`)}</p>}</div>
          {on ? <Tag tone="good">{t("isOn")}</Tag> : data.asked.includes(k) ? <Tag tone="wait">{t("asked")}</Tag> : ctx.agency ? <Tag>{t("isOff")}</Tag> : <button type="button" className="btn-quiet" disabled={busy} aria-label={`${t("askOn")}: ${t(`sw_${k}`)}`} onClick={async () => { if (await run(() => api.askSwitch(ctx.tenantId, k))) await reload(); }}>{t("askOn")}</button>}</li>); })}</ul></section>)}</>}</Page>
  );
}
