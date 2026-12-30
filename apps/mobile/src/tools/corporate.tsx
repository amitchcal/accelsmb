import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { LOCALES, LOCALE_NAMES, ORG_KINDS, ORG_STAGES, TOUCH_KINDS, fillLetter, formatPaise, istDay, letter, type FoundOrganisation, type Locale, type Organisation, type OrgKind, type OutreachCampaign } from "@accelsmb/core";
import { Button, Choices, s } from "@/ui";
import { Card, Empty, Form, Head, Page, Row, State, Toggle, shownDay, useTool, type Ask } from "./kit";

type Tab = "list" | "find" | "letters" | "mailbox";
/** Offices, schools and others that may order for many people. */
export function Corporate() {
  const [tab, setTab] = useState<Tab>("list");
  return tab === "find" ? <Find tab={tab} go={setTab} /> : tab === "letters" ? <Letters tab={tab} go={setTab} /> : tab === "mailbox" ? <Mailbox tab={tab} go={setTab} /> : <List tab={tab} go={setTab} />;
}
type P = { tab: Tab; go: (t: Tab) => void };
type Tool = Pick<ReturnType<typeof useTool>, "t">;
const TabBar = ({ tab, go, t }: P & Tool) => <Choices label={t("sw_corporate")} value={tab} options={[{ value: "list", label: t("tabList") }, { value: "find", label: t("tabFind") }, { value: "letters", label: t("tabLetters") }, { value: "mailbox", label: t("tabMailbox") }]} onChange={(v) => go(v as Tab)} />;
const orgAsk = (t: Tool["t"], o?: Organisation): Ask[] => [{ key: "name", label: t("name"), value: o?.name, max: 160 }, { key: "kind", label: t("orgKind"), kind: "choice", value: o?.kind ?? "office", options: ORG_KINDS.map((k) => ({ value: k, label: t(`ok_${k}`) })) }, { key: "contact", label: t("contactPerson"), value: o?.contact, optional: true, max: 120 }, { key: "phone", label: t("phone"), kind: "phone", value: o?.phone ?? "", optional: true }, { key: "email", label: t("email"), kind: "email", value: o?.email ?? "", optional: true }, { key: "website", label: t("website"), value: o?.website ?? "", optional: true, max: 300 }, { key: "area", label: t("areaName"), value: o?.area, optional: true, max: 120 }, { key: "headcount", label: t("headcount"), kind: "number", value: o?.headcount ? String(o.headcount) : "", optional: true }, { key: "notes", label: t("notes"), kind: "area", value: o?.notes, optional: true, max: 4000 }];
const orgOf = (v: Record<string, string>) => ({ ...v, headcount: v.headcount ? Math.trunc(Number(v.headcount)) : null });

function List({ tab, go }: P) {
  const tool = useTool((api, id) => api.organisations(id)), { api, id, t, data, busy, run } = tool, [adding, setAdding] = useState(false), [one, setOne] = useState<string | null>(null), today = istDay();
  if (one) return <One id={one} back={() => { setOne(null); void tool.state.refresh(); }} />;
  return (
    <Page tool={tool}><TabBar tab={tab} go={go} t={t} />{data && <><Text style={s.muted}>{t("organisationsHelp")}</Text>
      {adding ? <Form ask={orgAsk(t)} busy={busy} submit={t("addOrganisation")} close={() => setAdding(false)} onSubmit={async (v) => { if (await run(() => api.addOrganisation(id, orgOf(v)))) setAdding(false); }} /> : <Button label={t("addOrganisation")} onPress={() => setAdding(true)} />}
      {!data.length && <Empty>{t("noOrganisations")}</Empty>}
      {data.map((o) => <Card key={o.id} tone={!o.doNotContact && o.nextOn && o.nextOn <= today && !["won", "lost"].includes(o.stage) ? "wait" : undefined}><Text style={s.strong}>{o.name}</Text><Text style={s.muted}>{[t(`ok_${o.kind}`), o.area, o.distanceKm !== null && `${o.distanceKm} km`].filter(Boolean).join(", ")}</Text><State tone={o.doNotContact ? "bad" : o.stage === "won" ? "good" : "plain"}>{o.doNotContact ? t("doNotContact") : t(`os_${o.stage}`)}</State>{o.nextOn && <Row a={t("nextDate")} b={shownDay(o.nextOn)} />}{o.salesPaise > 0 && <Row a={t("sales")} b={formatPaise(o.salesPaise)} strong />}<Button quiet label={`${t("openIt")}: ${o.name}`} onPress={() => setOne(o.id)} /></Card>)}</>}</Page>
  );
}
function One({ id: org, back }: { id: string; back: () => void }) {
  const tool = useTool((api, id) => api.organisation(id, org), org), { api, id, me, t, locale, data: o, busy, run } = tool, [edit, setEdit] = useState(false), [note, setNote] = useState(false), change = (v: unknown) => void run(() => api.updateOrganisation(id, org, v));
  const help = (k: "call" | "visit") => fillLetter(letter(k, locale, me?.features ?? []).body, { organisation: o!.name, contact: o!.contact, business: me?.tenantName ?? "", link: "[link]", phone: `[${t("phone")}]` });
  return (
    <Page tool={tool}><Button quiet label={t("back")} onPress={back} />{o && <><Head>{o.name}</Head>
      <Card><Text style={s.muted}>{[t(`ok_${o.kind}`), o.area, o.distanceKm !== null && `${o.distanceKm} km`].filter(Boolean).join(", ")}</Text>{!!o.contact && <Text style={s.text}>{o.contact}</Text>}{o.phone && <Button quiet label={o.phone} onPress={() => void Linking.openURL(`tel:${o.phone}`)} />}{o.email && <Text style={s.text}>{o.email}</Text>}{o.emailFrom && <Text style={s.muted}>{t("addressFrom")} {o.emailFrom}</Text>}{!!o.notes && <Text style={s.text}>{o.notes}</Text>}
        <Text style={s.strong}>{t("stage")}</Text><Choices label={t("stage")} value={o.stage} options={ORG_STAGES.map((x) => ({ value: x, label: t(`os_${x}`) }))} onChange={(stage) => change({ stage })} />{o.nextOn && <Row a={t("nextDate")} b={shownDay(o.nextOn)} />}<Toggle label={t("doNotContact")} on={o.doNotContact} busy={busy} onChange={(doNotContact) => change({ doNotContact })} /></Card>
      {edit ? <Form ask={orgAsk(t, o)} busy={busy} submit={t("save")} close={() => setEdit(false)} onSubmit={async (v) => { if (await run(() => api.updateOrganisation(id, org, orgOf(v)))) setEdit(false); }} /> : <Button quiet label={t("edit")} onPress={() => setEdit(true)} />}
      {!o.doNotContact && (note ? <Form busy={busy} submit={t("save")} close={() => setNote(false)} ask={[{ key: "kind", label: t("noteTouch"), kind: "choice", options: TOUCH_KINDS.map((k) => ({ value: k, label: t(`tk_${k}`) })) }, { key: "note", label: t("whatHappened"), kind: "area", optional: true, max: 1000 }, { key: "nextOn", label: t("nextDate"), kind: "date", optional: true }]} onSubmit={async (v) => { if (await run(() => api.touchOrganisation(id, org, { kind: v.kind, note: v.note, nextOn: v.nextOn || null }))) setNote(false); }} /> : <Button label={t("noteTouch")} onPress={() => setNote(true)} />)}
      {!o.doNotContact && (["call", "visit"] as const).map((k) => <Card key={k}><Text style={s.strong}>{t(k === "call" ? "helpCall" : "helpVisit")}</Text><Text style={s.text}>{help(k)}</Text></Card>)}
      {o.touches.length > 0 && <Head>{t("history")}</Head>}{o.touches.map((x) => <Card key={x.id}><Text style={s.strong}>{t(`tk_${x.kind}`)}</Text><Text style={s.muted}>{shownDay(istDay(new Date(x.at)))}{x.by ? `, ${x.by}` : ""}</Text>{!!x.note && <Text style={s.text}>{x.note}</Text>}</Card>)}
    </>}</Page>
  );
}
const Kinds = ({ value, onChange, t }: { value: OrgKind[]; onChange: (v: OrgKind[]) => void } & Tool) => <View><Text style={s.strong}>{t("whichKinds")}</Text>{ORG_KINDS.map((k) => <Toggle key={k} label={t(`ok_${k}`)} on={value.includes(k)} onChange={(on) => onChange(on ? [...value, k] : value.filter((x) => x !== k))} />)}</View>;
function Find({ tab, go }: P) {
  const tool = useTool(async () => true), { api, id, t, busy, run } = tool, [kinds, setKinds] = useState<OrgKind[]>(["office"]), [asked, setAsked] = useState<{ kinds: OrgKind[]; radiusKm: number } | null>(null), [res, setRes] = useState<{ practice: boolean; found: FoundOrganisation[] } | null>(null), [ids, setIds] = useState<string[]>([]);
  const look = async (v: { kinds: OrgKind[]; radiusKm: number }) => { setRes(await api.findOrganisations(id, v)); setAsked(v); setIds([]); };
  return (
    <Page tool={tool}><TabBar tab={tab} go={go} t={t} /><Text style={s.muted}>{t("findHelp")}</Text>
      <Form busy={busy} submit={t("findNow")} ask={[{ key: "km", label: t("howFar"), kind: "number", value: "5" }]} onSubmit={(v) => { if (kinds.length) void run(() => look({ kinds, radiusKm: Math.min(15, Math.max(1, Math.trunc(Number(v.km)))) }), "searched"); }}><Kinds value={kinds} onChange={setKinds} t={t} /></Form>
      {res && <>{res.practice ? <Text style={s.strong}>{t("practiceFound")}</Text> : <Text accessibilityRole="link" style={[s.muted, { textDecorationLine: "underline" }]} onPress={() => void Linking.openURL("https://www.openstreetmap.org/copyright")}>{t("mapCredit")}</Text>}{!res.found.length && <Empty>{t("foundNone")}</Empty>}
        {res.found.map((f) => <Card key={f.outsideId}>{f.known ? <><Text style={s.strong}>{f.name}</Text><State tone="good">{t("onList")}</State></> : <Toggle label={f.name} on={ids.includes(f.outsideId)} onChange={(on) => setIds(on ? [...ids, f.outsideId] : ids.filter((x) => x !== f.outsideId))} />}<Text style={s.muted}>{[t(`ok_${f.kind}`), f.area, `${f.distanceKm} km`, f.email && t("hasEmail")].filter(Boolean).join(", ")}</Text></Card>)}
        {ids.length > 0 && <Button busy={busy} label={`${t("addChosen")} (${ids.length})`} onPress={() => void run(async () => { await api.addFound(id, { ...asked!, ids: ids.slice(0, 100) }); await look(asked!); })} />}</>}</Page>
  );
}
function Letters({ tab, go }: P) {
  const tool = useTool((api, id) => api.outreach(id)), { api, id, t, data, busy, run, can } = tool, [edit, setEdit] = useState<OutreachCampaign | "new" | null>(null), owner = can("campaigns.approve");
  return (
    <Page tool={tool}><TabBar tab={tab} go={go} t={t} />{data && <><Text style={s.muted}>{t("lettersHelp")}</Text>{data.practice && <Text style={s.strong}>{t("practiceMail")}</Text>}{data.mailbox && <Row a={t("sentToday")} b={`${data.today.sent} / ${data.today.limit}`} strong />}
      {edit ? <LetterForm key={edit === "new" ? "new" : edit.id} old={edit === "new" ? null : edit} tool={tool} close={() => setEdit(null)} save={async (v) => { if (await run(() => (edit === "new" ? api.createOutreach(id, v) : api.updateOutreach(id, edit.id, v)))) setEdit(null); }} /> : <Button label={t("newLetters")} onPress={() => setEdit("new")} />}
      {!data.campaigns.length && !edit && <Empty>{t("noLetters")}</Empty>}
      {data.campaigns.map((c) => <Card key={c.id} tone={c.status === "paused" ? "wait" : undefined}><Text style={s.strong}>{c.name}</Text><State tone={c.status === "running" ? "good" : "plain"}>{t(`oc_${c.status}`)}</State><Text style={s.muted}>{c.criteria.kinds.map((k) => t(`ok_${k}`)).join(", ")}. {c.matching} {t("companiesFit")}</Text>{c.status === "paused" && c.pausedWhy && <State tone="wait">{t(`why_${c.pausedWhy}`)}</State>}
        {(["people", "sent", "replied", "stopped", "bounced", "won"] as const).map((k) => <Row key={k} a={t(`c_${k}`)} b={c.counts[k]} />)}{c.steps.map((x, i) => <View key={i}><Text style={s.strong}>{t("letterNo")} {i + 1}: {x.subject}</Text><Text style={s.text}>{x.body}</Text></View>)}
        {c.status === "running" ? <Button quiet busy={busy} label={t("pauseNow")} onPress={() => void run(() => api.moveOutreach(id, c.id, "paused"))} /> : c.status !== "done" && <>{owner ? <Button busy={busy} label={t("approveStart")} onPress={() => void run(() => api.moveOutreach(id, c.id, "running"))} /> : <Text style={s.muted}>{t("ownerStarts")}</Text>}<Button quiet label={t("edit")} onPress={() => setEdit(c)} /></>}</Card>)}</>}</Page>
  );
}
function LetterForm({ old, tool, close, save }: { old: OutreachCampaign | null; tool: Pick<ReturnType<typeof useTool>, "t" | "me" | "locale" | "busy">; close: () => void; save: (v: unknown) => Promise<void> }) {
  const { t, me, locale, busy } = tool, [lang, setLang] = useState<Locale>(locale), [kinds, setKinds] = useState<OrgKind[]>(old?.criteria.kinds ?? ["office"]);
  const steps = old?.steps ?? (["first", "second", "third"] as const).map((k, i) => ({ afterDays: [0, 4, 7][i]!, ...letter(k, lang, me?.features ?? []) }));
  return (<>{!old && <><Text style={s.strong}>{t("language")}</Text><Choices label={t("language")} value={lang} options={LOCALES.map((l) => ({ value: l, label: LOCALE_NAMES[l] }))} onChange={(l) => setLang(l as Locale)} /></>}
    <Form key={lang} busy={busy} submit={t("save")} close={close} ask={[{ key: "name", label: t("campaignName"), value: old?.name, max: 80 }, { key: "km", label: t("withinKm"), kind: "number", optional: true, value: old?.criteria.maxKm ? String(old.criteria.maxKm) : "" }, { key: "people", label: t("atLeastPeople"), kind: "number", optional: true, value: old?.criteria.minHeadcount ? String(old.criteria.minHeadcount) : "" }, { key: "area", label: t("areaName"), optional: true, value: old?.criteria.area },
      ...steps.flatMap((x, i): Ask[] => [...(i > 0 ? [{ key: `d${i}`, label: `${t("letterNo")} ${i + 1}: ${t("stepAfter")}`, kind: "number" as const, value: String(x.afterDays) }] : []), { key: `s${i}`, label: `${t("letterNo")} ${i + 1}: ${t("subject")}`, value: x.subject, max: 150 }, { key: `b${i}`, label: `${t("letterNo")} ${i + 1}: ${t("message")}`, kind: "area", value: x.body, max: 3000 }])]}
      onSubmit={(v) => save({ name: v.name, criteria: { kinds, maxKm: v.km ? Number(v.km) : null, minHeadcount: v.people ? Math.trunc(Number(v.people)) : null, area: v.area }, steps: steps.map((_, i) => ({ afterDays: i ? Math.trunc(Number(v[`d${i}`])) : 0, subject: v[`s${i}`], body: v[`b${i}`] })) })}><Kinds value={kinds} onChange={setKinds} t={t} /><Text style={s.muted}>{t("blanksHelp")}</Text></Form></>);
}
function Mailbox({ tab, go }: P) {
  const tool = useTool((api, id) => api.outreach(id)), { api, id, t, data, busy, run, can } = tool, owner = can("campaigns.approve"), m = data?.mailbox;
  return (
    <Page tool={tool}><TabBar tab={tab} go={go} t={t} />{data && <><Text style={s.muted}>{t("mailboxHelp")}</Text>{m?.problem && <Text style={s.bad}>{t("why_mailbox")}</Text>}{m?.sameDomain && <State tone="wait">{t("sameDomain")}</State>}{m?.domain.spf === false && <Text style={s.bad}>{t("noSpf")}</Text>}{m?.domain.dmarc === false && <State tone="wait">{t("noDmarc")}</State>}
      {m && <Card><Text style={s.strong}>{t("warmTitle")}</Text><Text style={s.text}>{t("warmHelp")}</Text>{m.warmDone ? <State tone="good">{t("warmReady")}</State> : m.warmFrom ? <><Row a={t("warmSince")} b={shownDay(m.warmFrom)} /><Row a={t("warmUntil")} b={shownDay(m.warmReadyOn!)} />{owner && istDay() >= m.warmReadyOn! && <Button busy={busy} label={t("warmFinish")} onPress={() => void run(() => api.warmup(id, "finish"))} />}</> : owner && <Button busy={busy} label={t("warmStart")} onPress={() => void run(() => api.warmup(id, "start"))} />}</Card>}
      {!owner ? <Empty>{t("ownerMailbox")}</Empty> : <Form key={m?.fromEmail ?? "new"} busy={busy} submit={t("save")} ask={[{ key: "fromName", label: t("senderName"), value: m?.fromName, max: 80 }, { key: "fromEmail", label: t("senderEmail"), kind: "email", value: m?.fromEmail }, { key: "smtpHost", label: t("outServer"), kind: "email", value: m?.smtpHost }, { key: "smtpPort", label: t("outPort"), kind: "choice", value: String(m?.smtpPort ?? 465), options: [{ value: "465", label: "465" }, { value: "587", label: "587" }] }, { key: "imapHost", label: t("inServer"), kind: "email", value: m?.imapHost }, { key: "username", label: t("userName"), kind: "email", value: m?.username }, { key: "password", label: t("mailPassword"), kind: "secret", optional: !!m?.hasPassword }, { key: "perDay", label: t("perDay"), kind: "number", value: String(m?.perDay ?? 20) }]}
        onSubmit={({ password, ...v }) => void run(() => api.saveMailbox(id, { ...v, smtpPort: Number(v.smtpPort), perDay: Math.trunc(Number(v.perDay)), ...(password ? { password } : {}) }))} />}</>}</Page>
  );
}
