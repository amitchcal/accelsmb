"use client";
import { useState } from "react";
import { APPLICATION_STAGES, DUE_KINDS, PRODUCT_GROUPS, REGISTRATION_KINDS, REMIND_DAYS, byMember, dayText, formatPaise, caseClosed, rupeesToPaise, type Application, type DueKind, type Holding, type MessageKey, type ProductGroup } from "@accelsmb/core";
import { Switch, api } from "@/components/client";
import { Area, Choice, Empty, FormBox, Page, Person, Tag, Text, Who, num, orNull, str, useTool, type Ctx } from "./kit";

type T = (k: MessageKey) => string;
const REPEATS = ["0", "1", "3", "6", "12"] as const;
const fill = (text: string, v: Record<string, string | number>) => Object.entries(v).reduce((s, [k, x]) => s.replace(`{${k}}`, String(x)), text);
const inDays = (t: T, n: number) => (n === 0 ? t("dueToday") : n === 1 ? t("dueTomorrow") : n === -1 ? t("dueYesterday") : fill(t(n < 0 ? "daysLate" : "daysLeftText"), { n: Math.abs(n) }));
const about = (t: T, h: Pick<Holding, "provider" | "ending">) => [h.provider, h.ending && `${t("ending")} ${h.ending}`].filter(Boolean).join(", ");
const Group = ({ t, value }: { t: T; value?: ProductGroup }) => <Choice label={t("productGroup")} name="category" value={value} options={PRODUCT_GROUPS.map((g) => [g, t(`pg_${g}`)])} />;

/** The products this business deals in, one switch each, and its registrations (FIN-01). */
export function Products({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, async () => { const [items, registrations] = await Promise.all([api.catalog(ctx.tenantId), api.registrations(ctx.tenantId)]); return { items, registrations }; }, [ctx.tenantId]), [adding, setAdding] = useState(false);
  const groups = data ? [...Map.groupBy(data.items, (i) => i.category)] : [];
  return (
    <Page t={t} title={t("sw_products")} note={note} loading={!data} action={<button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("addProduct")}</button>}>
      <p className="text-muted">{t("productsHelp")}</p>
      {adding && <FormBox t={t} busy={busy} submit={t("addProduct")} close={() => setAdding(false)} onSubmit={async (f) => { if (await run(() => api.createItem(ctx.tenantId, { name: str(f, "name"), category: str(f, "category"), description: str(f, "about"), pricePaise: 0, isActive: true, attributes: {} }))) setAdding(false); }}>
        <Text label={t("product")} name="name" minLength={2} maxLength={120} autoFocus /><Text label={t("category")} name="category" maxLength={80} value={groups[0]?.[0] ?? t("pg_investments")} /><div className="sm:col-span-2"><Area label={`${t("description")} (${t("optional")})`} name="about" required={false} /></div></FormBox>}
      {groups.map(([name, items]) => <section key={name}><h2 className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-xl font-bold">{name}<span className="text-base font-normal text-muted">{fill(t("productCount"), { n: items.filter((i) => i.isActive).length, m: items.length })}</span></h2>
        <ul className="panel divide-y divide-line">{items.map((i) => <li key={i.id} className="flex items-center justify-between gap-3 py-2 pl-4 pr-2"><div className="min-w-0"><p className={i.isActive ? "font-semibold" : "text-muted"}>{i.name}</p>{i.description && <p className="text-sm text-muted">{i.description}</p>}</div><Switch on={i.isActive} disabled={busy} label={i.name} onChange={(isActive) => void run(() => api.updateItem(ctx.tenantId, i.id, { isActive }))} /></li>)}</ul></section>)}
      {data && ctx.caps.includes("profile.edit") && <section className="grid gap-2"><h2 className="text-xl font-bold">{t("registrationsTitle")}</h2><p className="text-muted">{t("registrationsHelp")}</p>
        <FormBox t={t} busy={busy} submit={t("save")} onSubmit={(f) => run(() => api.saveRegistrations(ctx.tenantId, REGISTRATION_KINDS.flatMap((kind) => { const number = str(f, kind); return number ? [{ kind, number }] : []; })))}>
          {REGISTRATION_KINDS.map((k) => <Text key={k} label={t(`rk_${k}`)} name={k} required={false} minLength={2} maxLength={80} value={data.registrations.find((r) => r.kind === k)?.number ?? ""} />)}</FormBox></section>}
    </Page>
  );
}

function HoldingForm({ ctx, t, busy, h, leadId, close, save }: { ctx: Ctx; t: T; busy: boolean; h?: Holding; /** Set when the customer is already known. */ leadId?: string; close: () => void; save: (v: unknown) => Promise<boolean> }) {
  const [kind, setKind] = useState<DueKind | "none">(h ? h.dueKind ?? "none" : "renewal");
  return (
    <FormBox t={t} busy={busy} submit={t(h ? "save" : "addHolding")} close={close} onSubmit={async (f) => {
      if (await save({ leadId: leadId ?? str(f, "leadId"), member: str(f, "member"), category: str(f, "category"), product: str(f, "product"), provider: str(f, "provider"), ending: str(f, "ending"), amountPaise: rupeesToPaise(num(f, "amount")), dueKind: kind === "none" ? null : kind, dueOn: kind === "none" ? null : orNull(f, "due"), everyMonths: num(f, "every") })) close();
    }}>
      {!leadId && <Person ctx={ctx} />}<Text label={`${t("familyMember")} (${t("optional")})`} name="member" value={h?.member} required={false} maxLength={80} /><Group t={t} value={h?.category} />
      <Text label={t("product")} name="product" value={h?.product} minLength={2} maxLength={120} /><Text label={`${t("provider")} (${t("optional")})`} name="provider" value={h?.provider} required={false} maxLength={120} />
      <Text label={`${t("numberEnding")} (${t("optional")})`} name="ending" value={h?.ending} required={false} maxLength={4} /><Text label={t("holdingAmount")} name="amount" type="number" min={0} step="0.01" value={h ? h.amountPaise / 100 : ""} required={false} />
      <Choice label={t("dueKind")} value={kind} onChange={setKind} options={[...DUE_KINDS.map((k): [DueKind, string] => [k, t(`dk_${k}`)]), ["none", t("dk_none")]]} />
      {kind !== "none" && <><Text label={t("dueDay")} name="due" type="date" value={h?.dueOn ?? ""} /><Choice label={t("repeats")} name="every" value={h ? (String(h.everyMonths) as (typeof REPEATS)[number]) : kind === "renewal" ? "12" : kind === "maturity" ? "0" : "1"} key={kind} options={REPEATS.map((m) => [m, t(`every${m}`)])} /></>}
    </FormBox>
  );
}
const tone = (h: Holding) => (h.daysLeft! < 0 ? "bad" : h.daysLeft! <= 7 ? "wait" : "plain");
const What = ({ t, h, ctx }: { t: T; h: Holding; ctx: Ctx }) => <><p className="flex flex-wrap items-center gap-x-3 gap-y-1"><strong>{h.product}</strong><Tag>{t(`pg_${h.category}`)}</Tag></p><p className="text-muted">{[about(t, h), h.amountPaise > 0 && formatPaise(h.amountPaise)].filter(Boolean).join(", ")}</p>
  {h.dueOn && <p className="flex flex-wrap items-center gap-2">{t(`dk_${h.dueKind!}`)}: {dayText(h.dueOn, ctx.locale)}<Tag tone={tone(h)}>{inDays(t, h.daysLeft!)}</Tag></p>}</>;

/** Renewals, instalments, maturities and loan dates, nearest first (FIN-02). */
export function Dues({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, () => api.holdings(ctx.tenantId), [ctx.tenantId]), [only, setOnly] = useState<DueKind | "all">("all");
  const due = (data ?? []).filter((h) => h.dueOn && h.daysLeft! <= 60 && (only === "all" || h.dueKind === only));
  const parts: [MessageKey, Holding[]][] = [["dueLate", due.filter((h) => h.daysLeft! < 0)], ["dueWeek", due.filter((h) => h.daysLeft! >= 0 && h.daysLeft! <= 7)], ["dueLater", due.filter((h) => h.daysLeft! > 7)]];
  // A reminder is planned while one of its days is still ahead.
  const said = (h: Holding): MessageKey | null => (!h.mayRemind ? "pleaseCall" : h.remindedAt ? "reminderSent" : h.daysLeft! >= Math.min(...REMIND_DAYS[h.dueKind!]) ? "willRemind" : null);
  return (
    <Page t={t} title={t("sw_dues")} note={note} loading={!data}>
      <Choice label={t("dueKind")} value={only} onChange={setOnly} options={[["all", t("allStages")], ...DUE_KINDS.map((k): [DueKind, string] => [k, t(`dk_${k}`)])]} />
      {due.length === 0 && <Empty>{t("noDues")}</Empty>}
      {parts.filter(([, list]) => list.length).map(([title, list]) => <section key={title}><h2 className="mb-2 text-xl font-bold">{t(title)}</h2><ul className="panel divide-y divide-line">{list.map((h) => { const say = said(h); return (
        <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><p><Who ctx={ctx} leadId={h.leadId}>{h.name || h.phone}</Who>{h.member && `, ${h.member}`}</p><What t={t} h={h} ctx={ctx} />{say && <p className={say === "pleaseCall" ? "font-semibold text-gold-ink" : "text-muted"}>{t(say)}</p>}</div>
          <button type="button" className="btn-quiet" disabled={busy} aria-label={`${t("dueDone")}: ${h.product}, ${h.name}`} onClick={() => void run(() => api.dueDone(ctx.tenantId, h.id))}>{t("dueDone")}</button></li>); })}</ul></section>)}
    </Page>
  );
}

/** What one customer and the family hold, person by person. */
function Held({ ctx, t, list, busy, run }: { ctx: Ctx; t: T; list: Holding[]; busy: boolean; run: (work: () => Promise<unknown>) => Promise<boolean> }) {
  const [editing, setEditing] = useState<string | null>(null);
  return <>{byMember(list).map(([member, held]) => <div key={member}><h3 className="mb-1.5 font-bold text-muted">{member || t("theCustomer")}</h3><ul className="panel divide-y divide-line">{held.map((h) => (
    <li key={h.id} className="p-4">{editing === h.id ? <HoldingForm ctx={ctx} t={t} busy={busy} h={h} leadId={h.leadId} close={() => setEditing(null)} save={(v) => run(() => api.saveHolding(ctx.tenantId, h.id, v))} /> : <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><What t={t} h={h} ctx={ctx} /></div>
      <div className="flex gap-2"><button type="button" className="btn-quiet" aria-label={`${t("edit")}: ${h.product}`} onClick={() => setEditing(h.id)}>{t("edit")}</button><button type="button" className="btn-quiet" disabled={busy} aria-label={`${t("closeHolding")}: ${h.product}`} onClick={() => void run(() => api.closeHolding(ctx.tenantId, h.id))}>{t("closeHolding")}</button></div></div>}</li>))}</ul></div>)}</>;
}
export function Families({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, () => api.holdings(ctx.tenantId), [ctx.tenantId]), [adding, setAdding] = useState(false), [q, setQ] = useState("");
  const wanted = q.trim().toLowerCase(), families = [...Map.groupBy(data ?? [], (h) => h.leadId)].filter(([, l]) => !wanted || l.some((h) => `${h.name} ${h.phone} ${h.member} ${h.product} ${h.provider}`.toLowerCase().includes(wanted))).sort(([, a], [, b]) => a[0]!.name.localeCompare(b[0]!.name));
  return (
    <Page t={t} title={t("sw_holdings")} note={note} loading={!data} action={<button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("addHolding")}</button>}>
      {adding && <HoldingForm ctx={ctx} t={t} busy={busy} close={() => setAdding(false)} save={(v) => run(() => api.addHolding(ctx.tenantId, v))} />}
      {!adding && !!data?.length && <input type="search" className="field" aria-label={t("searchCustomers")} placeholder={t("searchCustomers")} value={q} onChange={(e) => setQ(e.target.value)} />}
      {families.length === 0 && <Empty>{t(data?.length ? "noMatch" : "noHoldings")}</Empty>}
      {families.map(([leadId, list]) => <section key={leadId} className="grid gap-3"><h2 className="text-xl"><Who ctx={ctx} leadId={leadId}>{list[0]!.name || list[0]!.phone}</Who></h2><Held ctx={ctx} t={t} list={list} busy={busy} run={run} /></section>)}
    </Page>
  );
}
/** The same list on the customer's own page (FIN-03). */
export function CustomerHoldings({ ctx, leadId }: { ctx: Ctx; leadId: string }) {
  const { t, data, note, busy, run } = useTool(ctx, async () => (await api.holdings(ctx.tenantId)).filter((h) => h.leadId === leadId), [ctx.tenantId, leadId]), [adding, setAdding] = useState(false);
  return (
    <section className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{t("sw_holdings")}</h2><button type="button" className="btn-quiet" onClick={() => setAdding(true)}>{t("addHolding")}</button></div>
      <p role="status" className={`font-semibold empty:hidden ${note?.ok ? "text-brand" : "text-bad"}`}>{note?.text}</p>
      {adding && <HoldingForm ctx={ctx} t={t} busy={busy} leadId={leadId} close={() => setAdding(false)} save={(v) => run(() => api.addHolding(ctx.tenantId, v))} />}
      {data?.length === 0 && <Empty>{t("noHoldings")}</Empty>}{data && <Held ctx={ctx} t={t} list={data} busy={busy} run={run} />}</section>
  );
}

const STAGE_TONE = { papers: "wait", submitted: "plain", review: "plain", approved: "good", completed: "good", declined: "bad" } as const;
/** Each loan, policy or KYC case: where it stands and what is missing (FIN-04). */
export function Applications({ ctx }: { ctx: Ctx }) {
  const { t, data, note, busy, run } = useTool(ctx, () => api.applications(ctx.tenantId), [ctx.tenantId]), [adding, setAdding] = useState(false);
  const change = (a: Application, v: Partial<Pick<Application, "stage" | "papers" | "note">>) => run(() => api.updateApplication(ctx.tenantId, a.id, v));
  const parts: [MessageKey, Application[]][] = [["openCases", (data ?? []).filter((a) => !caseClosed(a.stage))], ["finishedCases", (data ?? []).filter((a) => caseClosed(a.stage))]];
  return (
    <Page t={t} title={t("sw_applications")} note={note} loading={!data} action={<button type="button" className="btn-main" onClick={() => setAdding(true)}>{t("addApplication")}</button>}>
      {adding && <FormBox t={t} busy={busy} submit={t("addApplication")} close={() => setAdding(false)} onSubmit={async (f) => { if (await run(() => api.addApplication(ctx.tenantId, { leadId: str(f, "leadId"), member: str(f, "member"), category: str(f, "category"), product: str(f, "product"), provider: str(f, "provider"), papers: str(f, "papers").split("\n").map((p) => p.trim()).filter(Boolean), note: str(f, "note") }))) setAdding(false); }}>
        <Person ctx={ctx} /><Text label={`${t("familyMember")} (${t("optional")})`} name="member" required={false} maxLength={80} /><Group t={t} /><Text label={t("product")} name="product" minLength={2} maxLength={120} /><Text label={`${t("provider")} (${t("optional")})`} name="provider" required={false} maxLength={120} />
        <Area label={`${t("papersNeeded")} (${t("optional")})`} name="papers" required={false} rows={4} /><Area label={`${t("notes")} (${t("optional")})`} name="note" required={false} rows={4} maxLength={500} /></FormBox>}
      {data?.length === 0 && <Empty>{t("noApplications")}</Empty>}
      {parts.filter(([, l]) => l.length).map(([title, list]) => <section key={title}><h2 className="mb-2 text-xl font-bold">{t(title)}</h2><ul className="grid gap-3">{list.map((a) => { const missing = a.papers.filter((p) => !p.got).length; return (
        <li key={a.id} className="panel grid gap-3 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p><strong>{a.product}</strong>{a.provider && `, ${a.provider}`}</p><p className="text-muted"><Who ctx={ctx} leadId={a.leadId}>{a.name || a.phone}</Who>{a.member && `, ${a.member}`}</p></div><Tag tone={STAGE_TONE[a.stage]}>{t(`as_${a.stage}`)}</Tag></div>
          {a.papers.length > 0 && !caseClosed(a.stage) && <fieldset><legend className={`font-semibold ${missing ? "text-gold-ink" : "text-brand"}`}>{missing ? fill(t("papersMissing"), { n: missing }) : t("papersComplete")}</legend>{a.papers.map((p, i) => <label key={p.name} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-brand" checked={p.got} disabled={busy} onChange={(e) => void change(a, { papers: a.papers.map((x, n) => (n === i ? { ...x, got: e.target.checked } : x)) })} />{p.name}</label>)}</fieldset>}
          {a.note && <p className="text-muted">{a.note}</p>}
          <Choice label={t("stage")} value={a.stage} onChange={(stage) => void change(a, { stage })} options={APPLICATION_STAGES.map((s) => [s, t(`as_${s}`)])} /></li>); })}</ul></section>)}
    </Page>
  );
}
