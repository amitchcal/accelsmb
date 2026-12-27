"use client";
import { useState } from "react";
import { ORG_KINDS, ORG_STAGES, TOUCH_KINDS, fillLetter, formatPaise, istDay, letter, type FoundOrganisation, type Locale, type Organisation, type OrgKind, type OrganisationDetail, type OutreachCampaign, type OutreachView } from "@accelsmb/core";
import { Field, Switch, api } from "@/components/client";
import { Area, Choice, Empty, FormBox, Page, Tag, Text, orNull, str, useTool, type Ctx } from "./kit";

type Tab = "list" | "find" | "letters" | "mailbox";
/** Offices, schools and others that may order for many people (COR-01 to COR-06). */
export function Corporate({ ctx }: { ctx: Ctx }) {
  const [tab, setTab] = useState<Tab>("list"), { t } = useTool(ctx, async () => null, []);
  return (
    <div className="grid gap-5"><div className="flex gap-2 overflow-x-auto">{([["list", "tabList"], ["find", "tabFind"], ["letters", "tabLetters"], ["mailbox", "tabMailbox"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} className={`${tab === k ? "btn-main" : "btn-quiet"} shrink-0`} onClick={() => setTab(k)}>{t(l)}</button>)}</div>
      {tab === "list" ? <List ctx={ctx} /> : tab === "find" ? <Find ctx={ctx} /> : tab === "letters" ? <Letters ctx={ctx} /> : <Mailbox ctx={ctx} />}</div>
  );
}
const fields = (f: FormData) => ({ name: str(f, "name"), kind: f.get("kind"), contact: str(f, "contact"), phone: str(f, "phone"), email: str(f, "email"), website: str(f, "website"), area: str(f, "area"), headcount: orNull(f, "headcount") ? Number(str(f, "headcount")) : null, notes: str(f, "notes") });

function List({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run, reload } = useTool(ctx, () => api.organisations(ctx.tenantId), [ctx.tenantId]);
  const [open, setOpen] = useState<"add" | "import" | null>(null), [one, setOne] = useState<string | null>(null), [q, setQ] = useState(""), [told, setTold] = useState(""), today = istDay();
  if (one) return <One ctx={ctx} id={one} back={() => { setOne(null); void reload(); }} />;
  const shown = data?.filter((o) => !q.trim() || `${o.name} ${o.area} ${o.contact}`.toLowerCase().includes(q.trim().toLowerCase())) ?? [];
  return (
    <Page title={t("sw_corporate")} note={note} loading={!data} t={t} action={<div className="flex flex-wrap gap-2"><button type="button" className="btn-main" onClick={() => setOpen(open === "add" ? null : "add")}>{t("addOrganisation")}</button><button type="button" className="btn-quiet" onClick={() => setOpen(open === "import" ? null : "import")}>{t("importList")}</button></div>}>{data && <>
      <p className="text-muted">{t("organisationsHelp")}</p>{told && <p role="status" className="font-semibold">{told}</p>}
      {open === "add" && <FormBox t={t} busy={busy} submit={t("addOrganisation")} close={() => setOpen(null)} onSubmit={async (f) => { if (await run(() => api.addOrganisation(ctx.tenantId, fields(f)))) { setOpen(null); await reload(); } }}><OrgFields t={t} /></FormBox>}
      {open === "import" && <FormBox t={t} busy={busy} submit={t("importList")} close={() => setOpen(null)} onSubmit={async (f) => { const file = f.get("file") as File; setTold(""); if (await run(async () => { const r = await api.importOrganisations(ctx.tenantId, await file.text()); setTold(`${r.added} ${t("wereAdded")}, ${r.skipped} ${t("wereSkipped")}`); })) { setOpen(null); await reload(); } }}><div className="sm:col-span-2"><Field label={t("importList")} hint={t("importHelp")}>{(p) => <input {...p} type="file" name="file" accept=".csv,text/csv" required />}</Field></div></FormBox>}
      {data.length > 8 && <Field label={t("searchItems")}>{(p) => <input {...p} type="search" value={q} onChange={(e) => setQ(e.target.value)} />}</Field>}
      {!data.length ? <Empty>{t("noOrganisations")}</Empty> : <ul className="grid gap-3">{shown.map((o) => <li key={o.id}><button type="button" className="panel grid w-full gap-1 p-4 text-left hover:border-brand" onClick={() => setOne(o.id)}>
        <span className="flex flex-wrap items-center justify-between gap-2"><strong className="text-lg">{o.name}</strong><span className="flex flex-wrap gap-2">{o.doNotContact ? <Tag tone="bad">{t("doNotContact")}</Tag> : o.nextOn && o.nextOn <= today && !["won", "lost"].includes(o.stage) && <Tag tone="wait">{t("dueNow")}</Tag>}<Tag tone={o.stage === "won" ? "good" : "plain"}>{t(`os_${o.stage}`)}</Tag></span></span>
        <span className="text-muted">{[t(`ok_${o.kind}`), o.area, o.distanceKm !== null && `${o.distanceKm} km`, o.email ? t("hasEmail") : null].filter(Boolean).join(", ")}</span>{o.salesPaise > 0 && <span className="font-semibold text-brand">{t("sales")}: {formatPaise(o.salesPaise)}</span>}</button></li>)}</ul>}
    </>}</Page>
  );
}
type T = ReturnType<typeof useTool>["t"];
const OrgFields = ({ t, o }: { t: T; o?: Organisation }) => (<><Text name="name" label={t("name")} value={o?.name} minLength={2} maxLength={160} /><Choice name="kind" label={t("orgKind")} value={o?.kind ?? "office"} options={ORG_KINDS.map((k) => [k, t(`ok_${k}`)])} />
  <Text name="contact" label={t("contactPerson")} value={o?.contact} required={false} maxLength={120} /><Text name="phone" label={t("phone")} type="tel" value={o?.phone ?? ""} required={false} /><Text name="email" label={t("email")} type="email" value={o?.email ?? ""} required={false} /><Text name="website" label={t("website")} value={o?.website ?? ""} required={false} />
  <Text name="area" label={t("areaName")} value={o?.area} required={false} maxLength={120} /><Text name="headcount" label={t("headcount")} type="number" min={1} value={o?.headcount ?? ""} required={false} /><div className="sm:col-span-2"><Area name="notes" label={t("notes")} value={o?.notes} required={false} maxLength={4000} /></div></>);

function One({ ctx, id, back }: { ctx: Ctx; id: string; back: () => void }) {
  const { t, data: o, note, busy, run, reload } = useTool<OrganisationDetail>(ctx, () => api.organisation(ctx.tenantId, id), [ctx.tenantId, id]), [edit, setEdit] = useState(false);
  const act = async (work: () => Promise<unknown>) => { const ok = await run(work); if (ok) await reload(); return ok; };
  const help = (kind: "call" | "visit") => { const l = letter(kind, ctx.locale, ctx.features); return { title: t(kind === "call" ? "helpCall" : "helpVisit"), body: fillLetter(l.body, { organisation: o!.name, contact: o!.contact, business: "{{business}}", link: "{{link}}", phone: "{{phone}}" }).replace(/\{\{(\w+)\}\}/g, "[$1]") }; };
  return (
    <Page title={o?.name ?? ""} note={note} loading={!o} t={t} action={<button type="button" className="btn-quiet" onClick={back}>{t("back")}</button>}>{o && <>
      <section className="panel grid gap-3 p-5"><p className="text-muted">{[t(`ok_${o.kind}`), o.area, o.distanceKm !== null && `${o.distanceKm} km`, o.headcount && `${o.headcount} ${t("people").toLowerCase()}`].filter(Boolean).join(", ")}</p>
        {o.contact && <p>{o.contact}</p>}<p className="flex flex-wrap gap-x-5 gap-y-2">{o.phone && <a href={`tel:${o.phone}`} className="font-semibold underline underline-offset-4">{o.phone}</a>}{o.email && <span className="break-all">{o.email}</span>}{o.website && <a href={o.website} target="_blank" rel="noreferrer" className="break-all underline">{o.website}</a>}</p>
        {o.emailFrom && <p className="break-all text-sm text-muted">{t("addressFrom")} {o.emailFrom}</p>}{o.notes && <p className="whitespace-pre-line">{o.notes}</p>}
        <div className="grid gap-4 sm:grid-cols-2"><Choice label={t("stage")} value={o.stage} options={ORG_STAGES.map((s) => [s, t(`os_${s}`)])} onChange={(stage) => void act(() => api.updateOrganisation(ctx.tenantId, id, { stage }))} />
          <Field label={t("nextDate")}>{(p) => <input {...p} type="date" value={o.nextOn ?? ""} disabled={busy} onChange={(e) => void act(() => api.updateOrganisation(ctx.tenantId, id, { nextOn: e.target.value || null }))} />}</Field></div>
        <div className="flex items-center justify-between"><span className="font-semibold">{t("doNotContact")}</span><Switch on={o.doNotContact} disabled={busy} label={t("doNotContact")} onChange={(doNotContact) => void act(() => api.updateOrganisation(ctx.tenantId, id, { doNotContact }))} /></div>
        <button type="button" className="btn-quiet justify-self-start" aria-expanded={edit} onClick={() => setEdit(!edit)}>{t("edit")}</button></section>
      {edit && <FormBox t={t} busy={busy} submit={t("save")} close={() => setEdit(false)} onSubmit={async (f) => { if (await act(() => api.updateOrganisation(ctx.tenantId, id, fields(f)))) setEdit(false); }}><OrgFields t={t} o={o} /></FormBox>}
      {!o.doNotContact && <><h2 className="text-xl font-bold">{t("noteTouch")}</h2><FormBox key={o.touches.length} t={t} busy={busy} submit={t("save")} onSubmit={(f) => act(() => api.touchOrganisation(ctx.tenantId, id, { kind: f.get("kind"), note: str(f, "note"), nextOn: orNull(f, "nextOn") }))}><Choice name="kind" label={t("orgKind")} options={TOUCH_KINDS.map((k) => [k, t(`tk_${k}`)])} /><Text name="nextOn" type="date" label={t("nextDate")} required={false} /><div className="sm:col-span-2"><Area name="note" label={t("whatHappened")} required={false} /></div></FormBox>
        {(["call", "visit"] as const).map((k) => { const h = help(k); return <details key={k} className="panel p-4"><summary className="min-h-8 cursor-pointer font-semibold">{h.title}</summary><p className="mt-3 whitespace-pre-line">{h.body}</p></details>; })}</>}
      {(o.touches.length > 0 || o.leads.length > 0) && <section className="panel p-5"><h2 className="text-xl font-bold">{t("history")}</h2>
        {o.enquiries > 0 && <p>{t("fu_enquiries")}: {o.enquiries}. {t("sales")}: {formatPaise(o.salesPaise)}</p>}
        <ul className="mt-2 divide-y divide-line">{o.touches.map((x) => <li key={x.id} className="py-3"><strong>{t(`tk_${x.kind}`)}</strong> <span className="text-muted">{new Date(x.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}{x.by && `, ${x.by}`}</span>{x.note && <p className="whitespace-pre-line">{x.note}</p>}</li>)}</ul></section>}
    </>}</Page>
  );
}

function Kinds({ t, value, onChange }: { t: T; value: OrgKind[]; onChange: (v: OrgKind[]) => void }) {
  return <fieldset className="sm:col-span-2"><legend className="mb-1 font-semibold">{t("whichKinds")}</legend><div className="flex flex-wrap gap-2">{ORG_KINDS.map((k) => { const on = value.includes(k); return <button key={k} type="button" aria-pressed={on} className={on ? "btn-main" : "btn-quiet"} onClick={() => onChange(on ? value.filter((x) => x !== k) : [...value, k])}>{t(`ok_${k}`)}</button>; })}</div></fieldset>;
}
function Find({ ctx }: { ctx: Ctx }) {
  const { t, note, busy, run } = useTool(ctx, async () => null, []), [kinds, setKinds] = useState<OrgKind[]>(["office"]), [asked, setAsked] = useState<{ kinds: OrgKind[]; radiusKm: number } | null>(null), [res, setRes] = useState<{ practice: boolean; found: FoundOrganisation[] } | null>(null), [ids, setIds] = useState<string[]>([]);
  const look = async (v: { kinds: OrgKind[]; radiusKm: number }) => { const r = await api.findOrganisations(ctx.tenantId, v); setRes(r); setAsked(v); setIds([]); };
  return (
    <Page title={t("findNow")} note={note} loading={false} t={t}><p className="text-muted">{t("findHelp")}</p>
      <FormBox t={t} busy={busy || !kinds.length} submit={busy ? `${t("loading")}…` : t("findNow")} onSubmit={(f) => run(() => look({ kinds, radiusKm: Number(f.get("km")) }), "searched")}><Kinds t={t} value={kinds} onChange={setKinds} /><Text name="km" label={t("howFar")} type="number" min={1} max={15} value={5} /></FormBox>
      {res && <>{res.practice ? <p className="font-semibold">{t("practiceFound")}</p> : <p className="text-sm text-muted"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">{t("mapCredit")}</a></p>}
        {!res.found.length ? <Empty>{t("foundNone")}</Empty> : <><button type="button" className="btn-main justify-self-start" disabled={busy || !ids.length} onClick={() => void run(async () => { await api.addFound(ctx.tenantId, { ...asked!, ids: ids.slice(0, 100) }); await look(asked!); })}>{t("addChosen")} ({ids.length})</button>
          <ul className="panel divide-y divide-line">{res.found.map((f) => <li key={f.outsideId}><label className="flex min-h-14 items-center gap-3 p-4"><input type="checkbox" className="size-6 shrink-0" disabled={f.known} checked={ids.includes(f.outsideId)} onChange={(e) => setIds(e.target.checked ? [...ids, f.outsideId] : ids.filter((x) => x !== f.outsideId))} /><span className="min-w-0 flex-1"><strong>{f.name}</strong><br /><span className="text-muted">{[t(`ok_${f.kind}`), f.area, `${f.distanceKm} km`].filter(Boolean).join(", ")}</span></span>{f.known ? <Tag tone="good">{t("onList")}</Tag> : f.email ? <Tag>{t("hasEmail")}</Tag> : null}</label></li>)}</ul></>}</>}
    </Page>
  );
}

function Letters({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run, reload } = useTool<OutreachView>(ctx, () => api.outreach(ctx.tenantId), [ctx.tenantId]), [edit, setEdit] = useState<OutreachCampaign | "new" | null>(null);
  const act = async (work: () => Promise<unknown>) => { const ok = await run(work); if (ok) await reload(); return ok; }, owner = !ctx.agency && ctx.caps.includes("campaigns.approve");
  return (
    <Page title={t("tabLetters")} note={note} loading={!data} t={t} action={<button type="button" className="btn-main" onClick={() => setEdit("new")}>{t("newLetters")}</button>}>{data && <><p className="text-muted">{t("lettersHelp")}</p>{data.practice && <p className="font-semibold">{t("practiceMail")}</p>}
      {data.mailbox && <p>{t("sentToday")}: <strong className="tabular-nums">{data.today.sent} / {data.today.limit}</strong></p>}
      {edit && <LetterForm key={edit === "new" ? "new" : edit.id} ctx={ctx} old={edit === "new" ? null : edit} busy={busy} close={() => setEdit(null)} save={async (v) => { if (await act(() => (edit === "new" ? api.createOutreach(ctx.tenantId, v) : api.updateOutreach(ctx.tenantId, edit.id, v)))) setEdit(null); }} />}
      {!data.campaigns.length && !edit && <Empty>{t("noLetters")}</Empty>}
      <ul className="grid gap-3">{data.campaigns.map((c) => <li key={c.id} className="panel grid gap-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">{c.name}</h2><Tag tone={c.status === "running" ? "good" : c.status === "done" ? "plain" : "wait"}>{t(`oc_${c.status}`)}</Tag></div>
        <p className="text-muted">{[c.criteria.kinds.length ? c.criteria.kinds.map((k) => t(`ok_${k}`)).join(", ") : t("allStages"), c.criteria.maxKm && `${c.criteria.maxKm} km`, c.criteria.area].filter(Boolean).join(", ")}. {c.matching} {t("companiesFit")}.</p>
        {c.status === "paused" && c.pausedWhy && <p className="font-semibold text-gold-ink">{t(`why_${c.pausedWhy}`)}</p>}
        <dl className="grid grid-cols-3 gap-3 sm:grid-cols-6">{(["people", "sent", "replied", "stopped", "bounced", "won"] as const).map((k) => <div key={k}><dt className="text-sm text-muted">{t(`c_${k}`)}</dt><dd className="text-xl font-bold tabular-nums">{c.counts[k]}</dd></div>)}</dl>
        {c.steps.map((s, i) => <details key={i}><summary className="min-h-8 cursor-pointer font-semibold">{t("letterNo")} {i + 1}: {s.subject}</summary><p className="mt-2 whitespace-pre-line">{s.body}</p></details>)}
        <div className="flex flex-wrap gap-3">{c.status === "running" ? <button type="button" className="btn-quiet" disabled={busy} onClick={() => void act(() => api.moveOutreach(ctx.tenantId, c.id, "paused"))}>{t("pauseNow")}</button> : c.status !== "done" && <>{owner ? <button type="button" className="btn-main" disabled={busy} onClick={() => void act(() => api.moveOutreach(ctx.tenantId, c.id, "running"))}>{t("approveStart")}</button> : <p>{t("ownerStarts")}</p>}<button type="button" className="btn-quiet" onClick={() => setEdit(c)}>{t("edit")}</button></>}</div></li>)}</ul></>}</Page>
  );
}
function LetterForm({ ctx, old, busy, close, save }: { ctx: Ctx; old: OutreachCampaign | null; busy: boolean; close: () => void; save: (v: unknown) => Promise<void> }) {
  const { t } = useTool(ctx, async () => null, []), ready = (l: Locale) => (["first", "second", "third"] as const).map((k, i) => ({ afterDays: i === 0 ? 0 : i === 1 ? 4 : 7, ...letter(k, l, ctx.features) }));
  const [lang, setLang] = useState<Locale>(ctx.locale), [steps, setSteps] = useState(old?.steps ?? ready(ctx.locale)), [kinds, setKinds] = useState<OrgKind[]>(old?.criteria.kinds ?? ["office"]);
  const put = (i: number, v: Partial<(typeof steps)[number]>) => setSteps(steps.map((s, j) => (j === i ? { ...s, ...v } : s)));
  return (
    <FormBox t={t} busy={busy} submit={t("save")} close={close} onSubmit={(f) => save({ name: str(f, "name"), criteria: { kinds, maxKm: orNull(f, "km") ? Number(str(f, "km")) : null, minHeadcount: orNull(f, "people") ? Number(str(f, "people")) : null, area: str(f, "area") }, steps })}>
      <Text name="name" label={t("campaignName")} value={old?.name} minLength={2} maxLength={80} />
      {!old && <Choice label={t("language")} value={lang} options={[["en", "English"], ["hi", "हिन्दी"], ["bn", "বাংলা"], ["hinglish", "Hinglish"]]} onChange={(l) => { setLang(l); setSteps(ready(l)); }} />}
      <h3 className="text-lg font-bold sm:col-span-2">{t("whoGets")}</h3><Kinds t={t} value={kinds} onChange={setKinds} /><Text name="km" label={t("withinKm")} type="number" min={1} max={100} value={old?.criteria.maxKm ?? ""} required={false} /><Text name="people" label={t("atLeastPeople")} type="number" min={1} value={old?.criteria.minHeadcount ?? ""} required={false} /><Text name="area" label={`${t("areaName")} (${t("optional")})`} value={old?.criteria.area} required={false} />
      <p className="text-muted sm:col-span-2">{t("blanksHelp")}</p>
      {steps.map((s, i) => <fieldset key={i} className="grid gap-3 border-t border-line pt-4 sm:col-span-2"><legend className="sr-only">{t("letterNo")} {i + 1}</legend><div className="flex items-center justify-between"><strong>{t("letterNo")} {i + 1}</strong>{steps.length > 1 && i > 0 && <button type="button" className="btn-quiet" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>{t("remove")}</button>}</div>
        {i > 0 && <Field label={t("stepAfter")}>{(p) => <input {...p} type="number" min={3} max={30} required value={s.afterDays} onChange={(e) => put(i, { afterDays: Number(e.target.value) })} />}</Field>}
        <Field label={t("subject")}>{(p) => <input {...p} required minLength={3} maxLength={150} value={s.subject} onChange={(e) => put(i, { subject: e.target.value })} />}</Field><Field label={t("message")}>{(p) => <textarea {...p} rows={9} required minLength={40} maxLength={3000} value={s.body} onChange={(e) => put(i, { body: e.target.value })} />}</Field></fieldset>)}
      {steps.length < 3 && <button type="button" className="btn-quiet justify-self-start" onClick={() => setSteps([...steps, { afterDays: 5, subject: "", body: "" }])}>{t("addStep")}</button>}
    </FormBox>
  );
}

function Mailbox({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run, reload } = useTool<OutreachView>(ctx, () => api.outreach(ctx.tenantId), [ctx.tenantId]), owner = ctx.caps.includes("campaigns.approve"), m = data?.mailbox;
  const act = async (work: () => Promise<unknown>) => { const ok = await run(work); if (ok) await reload(); return ok; }, today = istDay();
  return (
    <Page title={t("tabMailbox")} note={note} loading={!data} t={t}>{data && <><p className="text-muted">{t("mailboxHelp")}</p>
      {m?.problem && <p className="panel border-bad bg-bad-tint p-4 font-semibold text-bad">{t("why_mailbox")}</p>}{m?.sameDomain && <p className="panel border-gold bg-gold-tint p-4 text-gold-ink">{t("sameDomain")}</p>}{m?.domain.spf === false && <p className="panel border-bad bg-bad-tint p-4 text-bad">{t("noSpf")}</p>}{m?.domain.dmarc === false && <p className="panel border-gold bg-gold-tint p-4 text-gold-ink">{t("noDmarc")}</p>}
      {m && <section className="panel grid gap-3 p-5"><h2 className="text-xl font-bold">{t("warmTitle")}</h2><p>{t("warmHelp")}</p>
        {m.warmDone ? <Tag tone="good">{t("warmReady")}</Tag> : m.warmFrom ? <><p>{t("warmSince")}: <strong>{m.warmFrom}</strong>. {t("warmUntil")}: <strong>{m.warmReadyOn}</strong></p>{owner && <button type="button" className="btn-main justify-self-start" disabled={busy || today < m.warmReadyOn!} onClick={() => void act(() => api.warmup(ctx.tenantId, "finish"))}>{t("warmFinish")}</button>}</> : owner && <button type="button" className="btn-main justify-self-start" disabled={busy} onClick={() => void act(() => api.warmup(ctx.tenantId, "start"))}>{t("warmStart")}</button>}</section>}
      {!owner ? <Empty>{t("ownerMailbox")}</Empty> : <FormBox key={m?.fromEmail ?? "new"} t={t} busy={busy} submit={t("save")} onSubmit={(f) => act(() => api.saveMailbox(ctx.tenantId, { fromName: str(f, "fromName"), fromEmail: str(f, "fromEmail"), smtpHost: str(f, "smtpHost"), smtpPort: Number(f.get("smtpPort")), imapHost: str(f, "imapHost"), username: str(f, "username"), perDay: Number(f.get("perDay")), ...(f.get("password") ? { password: String(f.get("password")) } : {}) }))}>
        <Text name="fromName" label={t("senderName")} value={m?.fromName} minLength={2} maxLength={80} /><Text name="fromEmail" label={t("senderEmail")} type="email" value={m?.fromEmail} />
        <Text name="smtpHost" label={t("outServer")} value={m?.smtpHost} placeholder="smtp.example.in" /><Choice name="smtpPort" label={t("outPort")} value={String(m?.smtpPort ?? 465)} options={[["465", "465"], ["587", "587"]]} /><Text name="imapHost" label={t("inServer")} value={m?.imapHost} placeholder="imap.example.in" /><Text name="username" label={t("userName")} value={m?.username} />
        <Field label={t("mailPassword")} hint={m?.hasPassword ? t("keepPassword") : undefined}>{(p) => <input {...p} name="password" type="password" autoComplete="new-password" required={!m?.hasPassword} minLength={4} />}</Field><Text name="perDay" label={t("perDay")} type="number" min={1} max={30} value={m?.perDay ?? 20} /></FormBox>}</>}</Page>
  );
}
