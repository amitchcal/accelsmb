import { useState } from "react";
import { Text, View } from "react-native";
import { APPLICATION_STAGES, DUE_KINDS, PRODUCT_GROUPS, REGISTRATION_KINDS, REMIND_DAYS, byMember, dayText, formatPaise, caseClosed, rupeesToPaise, type Application, type ApplicationStage, type DueKind, type Holding, type MessageKey } from "@accelsmb/core";
import { Button, C, Choices, Input, s } from "@/ui";
import { Card, Empty, Form, Head, Note, Page, State, Toggle, Who, useTool, type Ask } from "./kit";

type T = (k: MessageKey) => string;
const fill = (text: string, v: Record<string, string | number>) => Object.entries(v).reduce((x, [k, n]) => x.replace(`{${k}}`, String(n)), text);
const inDays = (t: T, n: number) => (n === 0 ? t("dueToday") : n === 1 ? t("dueTomorrow") : n === -1 ? t("dueYesterday") : fill(t(n < 0 ? "daysLate" : "daysLeftText"), { n: Math.abs(n) }));
const groups = (t: T) => PRODUCT_GROUPS.map((g) => ({ value: g, label: t(`pg_${g}`) }));

/** The products this business deals in, one switch each, and its registrations (FIN-01). */
export function Products() {
  const tool = useTool(async (api, id) => { const [items, registrations] = await Promise.all([api.catalog(id), api.registrations(id)]); return { items, registrations }; }), { api, id, t, data, busy, run } = tool, [adding, setAdding] = useState(false);
  return (
    <Page tool={tool}>{data && <><Text style={s.muted}>{t("productsHelp")}</Text>
      {adding ? <Form busy={busy} submit={t("addProduct")} close={() => setAdding(false)} ask={[{ key: "name", label: t("product"), max: 120 }, { key: "category", label: t("category"), max: 80, value: data.items[0]?.category ?? t("pg_investments") }, { key: "about", label: t("description"), kind: "area", optional: true, max: 1000 }]}
        onSubmit={async (v) => { if (await run(() => api.createItem(id, { name: v.name, category: v.category, description: v.about ?? "", pricePaise: 0, isActive: true, attributes: {} }))) setAdding(false); }} /> : <Button label={t("addProduct")} onPress={() => setAdding(true)} />}
      {[...Map.groupBy(data.items, (i) => i.category)].map(([name, items]) => <View key={name} style={{ gap: 8 }}><Head>{name}</Head><Text style={s.muted}>{fill(t("productCount"), { n: items.filter((i) => i.isActive).length, m: items.length })}</Text>
        <Card>{items.map((i) => <Toggle key={i.id} label={i.name} on={i.isActive} busy={busy} onChange={(isActive) => void run(() => api.updateItem(id, i.id, { isActive }))} />)}</Card></View>)}
      {tool.can("profile.edit") && <><Head>{t("registrationsTitle")}</Head><Text style={s.muted}>{t("registrationsHelp")}</Text>
        <Form busy={busy} submit={t("save")} ask={REGISTRATION_KINDS.map((k): Ask => ({ key: k, label: t(`rk_${k}`), optional: true, max: 80, value: data.registrations.find((r) => r.kind === k)?.number ?? "" }))} onSubmit={(v) => run(() => api.saveRegistrations(id, REGISTRATION_KINDS.flatMap((kind) => (v[kind] ? [{ kind, number: v[kind] }] : []))))} /></>}</>}
    </Page>
  );
}

const EVERY = ["0", "1", "3", "6", "12"] as const;
function HoldingForm({ t, busy, h, leadId, close, save }: { t: T; busy: boolean; h?: Holding; /** Set when the customer is already known. */ leadId?: string; close: () => void; save: (v: unknown) => Promise<boolean> }) {
  const [kind, setKind] = useState<string>(h ? h.dueKind ?? "none" : "renewal"), dated = kind !== "none";
  const ask: Ask[] = [
    ...(leadId ? [] : [{ key: "leadId", label: t("customer"), kind: "person" } as Ask]), { key: "member", label: t("familyMember"), value: h?.member, optional: true, max: 80 }, { key: "category", label: t("productGroup"), kind: "choice", options: groups(t), value: h?.category },
    { key: "product", label: t("product"), value: h?.product, max: 120 }, { key: "provider", label: t("provider"), value: h?.provider, optional: true, max: 120 }, { key: "ending", label: t("numberEnding"), value: h?.ending, optional: true, max: 4 }, { key: "amount", label: t("holdingAmount"), kind: "number", value: h ? String(h.amountPaise / 100) : "", optional: true },
    { key: "kind", label: t("dueKind"), kind: "choice", value: kind, options: [...DUE_KINDS.map((k) => ({ value: k as string, label: t(`dk_${k}`) })), { value: "none", label: t("dk_none") }] },
    ...(dated ? [{ key: "due", label: t("dueDay"), kind: "date", value: h?.dueOn ?? "" }, { key: "every", label: t("repeats"), kind: "choice", value: h ? String(h.everyMonths) : kind === "renewal" ? "12" : kind === "maturity" ? "0" : "1", options: EVERY.map((m) => ({ value: m as string, label: t(`every${m}`) })) }] as Ask[] : []),
  ];
  return <Form busy={busy} submit={t(h ? "save" : "addHolding")} close={close} ask={ask} onChange={(k, v) => { if (k === "kind") setKind(v); }} onSubmit={async (v) => {
    if (await save({ leadId: leadId ?? v.leadId, member: v.member ?? "", category: v.category, product: v.product, provider: v.provider ?? "", ending: v.ending ?? "", amountPaise: rupeesToPaise(Number(v.amount || 0)), dueKind: dated ? kind : null, dueOn: dated ? v.due : null, everyMonths: dated ? Number(v.every) : 0 })) close();
  }} />;
}
function What({ t, h, locale }: { t: T; h: Holding; locale: Parameters<typeof dayText>[1] }) {
  const line = [h.provider, h.ending && `${t("ending")} ${h.ending}`, h.amountPaise > 0 && formatPaise(h.amountPaise)].filter(Boolean).join(", ");
  return <><Text style={s.strong}>{h.product}</Text><Text style={s.muted}>{t(`pg_${h.category}`)}{line ? `, ${line}` : ""}</Text>{h.dueOn && <State tone={h.daysLeft! < 0 ? "bad" : h.daysLeft! <= 7 ? "wait" : "plain"}>{t(`dk_${h.dueKind!}`)}: {dayText(h.dueOn, locale)}, {inDays(t, h.daysLeft!)}</State>}</>;
}

/** Renewals, instalments, maturities and loan dates, nearest first (FIN-02). */
export function Dues() {
  const tool = useTool((api, id) => api.holdings(id)), { api, id, t, locale, data, busy, run } = tool, [only, setOnly] = useState<DueKind | "all">("all");
  const due = (data ?? []).filter((h) => h.dueOn && h.daysLeft! <= 60 && (only === "all" || h.dueKind === only));
  const parts: [MessageKey, Holding[]][] = [["dueLate", due.filter((h) => h.daysLeft! < 0)], ["dueWeek", due.filter((h) => h.daysLeft! >= 0 && h.daysLeft! <= 7)], ["dueLater", due.filter((h) => h.daysLeft! > 7)]];
  const said = (h: Holding): MessageKey | null => (!h.mayRemind ? "pleaseCall" : h.remindedAt ? "reminderSent" : h.daysLeft! >= Math.min(...REMIND_DAYS[h.dueKind!]) ? "willRemind" : null);
  return (
    <Page tool={tool}>{data && <><Choices label={t("dueKind")} value={only} onChange={(v) => setOnly(v as DueKind | "all")} options={[{ value: "all" as const, label: t("allStages") }, ...DUE_KINDS.map((k) => ({ value: k, label: t(`dk_${k}`) }))]} />
      {due.length === 0 && <Empty>{t("noDues")}</Empty>}
      {parts.filter(([, l]) => l.length).map(([title, list]) => <View key={title} style={{ gap: 12 }}><Head>{t(title)}</Head>{list.map((h) => { const say = said(h); return (
        <Card key={h.id} tone={h.daysLeft! < 0 ? "bad" : undefined}><Who leadId={h.leadId}>{`${h.name || h.phone || ""}${h.member ? `, ${h.member}` : ""}`}</Who><What t={t} h={h} locale={locale} />{say && <Text style={say === "pleaseCall" ? [s.strong, { color: C.goldInk }] : s.muted}>{t(say)}</Text>}<Button quiet busy={busy} label={t("dueDone")} onPress={() => void run(() => api.dueDone(id, h.id))} /></Card>); })}</View>)}</>}
    </Page>
  );
}

type Tooling = Pick<ReturnType<typeof useTool<Holding[]>>, "api" | "id" | "t" | "locale" | "busy" | "run">;
/** What one customer and the family hold, person by person. */
function Held({ list, tool: { api, id, t, locale, busy, run } }: { list: Holding[]; tool: Tooling }) {
  const [editing, setEditing] = useState<string | null>(null);
  return <>{byMember(list).map(([member, held]) => <View key={member} style={{ gap: 8 }}><Text style={[s.strong, { color: C.muted }]}>{member || t("theCustomer")}</Text>{held.map((h) => editing === h.id
    ? <HoldingForm key={h.id} t={t} busy={busy} h={h} leadId={h.leadId} close={() => setEditing(null)} save={(v) => run(() => api.saveHolding(id, h.id, v))} />
    : <Card key={h.id}><What t={t} h={h} locale={locale} /><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Button quiet label={t("edit")} onPress={() => setEditing(h.id)} /><Button quiet busy={busy} label={t("closeHolding")} onPress={() => void run(() => api.closeHolding(id, h.id))} /></View></Card>)}</View>)}</>;
}
export function Families() {
  const tool = useTool((api, id) => api.holdings(id)), { api, id, t, data, busy, run } = tool, [adding, setAdding] = useState(false), [q, setQ] = useState(""), wanted = q.trim().toLowerCase();
  const families = [...Map.groupBy(data ?? [], (h) => h.leadId)].filter(([, l]) => !wanted || l.some((h) => `${h.name} ${h.phone} ${h.member} ${h.product} ${h.provider}`.toLowerCase().includes(wanted))).sort(([, a], [, b]) => a[0]!.name.localeCompare(b[0]!.name));
  return (
    <Page tool={tool}>{data && <>{adding ? <HoldingForm t={t} busy={busy} close={() => setAdding(false)} save={(v) => run(() => api.addHolding(id, v))} /> : <Button label={t("addHolding")} onPress={() => setAdding(true)} />}
      {!adding && data.length > 0 && <Input label={t("searchCustomers")} value={q} onChangeText={setQ} />}{families.length === 0 && <Empty>{t(data.length ? "noMatch" : "noHoldings")}</Empty>}
      {families.map(([leadId, list]) => <View key={leadId} style={{ gap: 8, marginTop: 8 }}><Who leadId={leadId}>{list[0]!.name || list[0]!.phone || ""}</Who><Held list={list} tool={tool} /></View>)}</>}
    </Page>
  );
}
/** The same list on the customer's own page (FIN-03). */
export function CustomerHoldings({ leadId }: { leadId: string }) {
  const tool = useTool(async (api, id) => (await api.holdings(id)).filter((h) => h.leadId === leadId), leadId), { api, id, t, data, busy, run, note } = tool, [adding, setAdding] = useState(false);
  return (
    <View style={{ gap: 12 }}><Head>{t("sw_holdings")}</Head><Note note={note} t={t} />{tool.state.error && <Text style={s.bad}>{t(tool.state.error)}</Text>}
      {data?.length === 0 && <Empty>{t("noHoldings")}</Empty>}{data && <Held list={data} tool={tool} />}
      {adding ? <HoldingForm t={t} busy={busy} leadId={leadId} close={() => setAdding(false)} save={(v) => run(() => api.addHolding(id, v))} /> : <Button quiet label={t("addHolding")} onPress={() => setAdding(true)} />}</View>
  );
}

const STAGE_TONE = { papers: "wait", submitted: "plain", review: "plain", approved: "good", completed: "good", declined: "bad" } as const;
/** Each loan, policy or KYC case: where it stands and what is missing (FIN-04). */
export function Applications() {
  const tool = useTool((api, id) => api.applications(id)), { api, id, t, data, busy, run } = tool, [adding, setAdding] = useState(false);
  const change = (a: Application, v: Partial<Pick<Application, "stage" | "papers">>) => void run(() => api.updateApplication(id, a.id, v));
  const parts: [MessageKey, Application[]][] = [["openCases", (data ?? []).filter((a) => !caseClosed(a.stage))], ["finishedCases", (data ?? []).filter((a) => caseClosed(a.stage))]];
  return (
    <Page tool={tool}>{data && <>
      {adding ? <Form busy={busy} submit={t("addApplication")} close={() => setAdding(false)} ask={[{ key: "leadId", label: t("customer"), kind: "person" }, { key: "member", label: t("familyMember"), optional: true, max: 80 }, { key: "category", label: t("productGroup"), kind: "choice", options: groups(t) }, { key: "product", label: t("product"), max: 120 }, { key: "provider", label: t("provider"), optional: true, max: 120 }, { key: "papers", label: t("papersNeeded"), kind: "area", optional: true, max: 1200 }, { key: "note", label: t("notes"), kind: "area", optional: true, max: 500 }]}
        onSubmit={async (v) => { if (await run(() => api.addApplication(id, { leadId: v.leadId, member: v.member ?? "", category: v.category, product: v.product, provider: v.provider ?? "", papers: (v.papers ?? "").split("\n").map((p) => p.trim()).filter(Boolean), note: v.note ?? "" }))) setAdding(false); }} /> : <Button label={t("addApplication")} onPress={() => setAdding(true)} />}
      {data.length === 0 && <Empty>{t("noApplications")}</Empty>}
      {parts.filter(([, l]) => l.length).map(([title, list]) => <View key={title} style={{ gap: 12 }}><Head>{t(title)}</Head>{list.map((a) => { const missing = a.papers.filter((p) => !p.got).length; return (
        <Card key={a.id}><Text style={s.strong}>{a.product}{a.provider ? `, ${a.provider}` : ""}</Text><Who leadId={a.leadId}>{`${a.name || a.phone || ""}${a.member ? `, ${a.member}` : ""}`}</Who><State tone={STAGE_TONE[a.stage]}>{t(`as_${a.stage}`)}</State>
          {a.papers.length > 0 && !caseClosed(a.stage) && <><Text style={[s.strong, { color: missing ? C.goldInk : C.brand }]}>{missing ? fill(t("papersMissing"), { n: missing }) : t("papersComplete")}</Text>{a.papers.map((p, i) => <Toggle key={p.name} label={p.name} on={p.got} busy={busy} onChange={(got) => change(a, { papers: a.papers.map((x, n) => (n === i ? { ...x, got } : x)) })} />)}</>}
          {!!a.note && <Text style={s.muted}>{a.note}</Text>}<Choices label={t("stage")} value={a.stage} onChange={(stage) => change(a, { stage: stage as ApplicationStage })} options={APPLICATION_STAGES.map((x) => ({ value: x, label: t(`as_${x}`) }))} /></Card>); })}</View>)}</>}
    </Page>
  );
}
