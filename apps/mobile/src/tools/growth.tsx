import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { DAYS, FIGURES, SEARCH_PLACES, SWITCH_GROUPS, SWITCH_NEEDS, better, dayName, formatPaise, rupeesToPaise, type Figure } from "@accelsmb/core";
import { Button, C, s } from "@/ui";
import { Card, Empty, Form, Head, Page, Row, State, shownDay, useTool, type Ask } from "./kit";

export const figureText = (f: Figure, v: number | undefined) => (v === undefined ? "–" : f === "salesPaise" ? formatPaise(v) : v.toLocaleString("en-IN"));
const asTyped = (f: Figure, v: number | undefined) => (v === undefined ? "" : String(f === "salesPaise" ? v / 100 : v));
const read = (v: Record<string, string>, p: string) => Object.fromEntries(FIGURES.flatMap((f) => (v[p + f] ? [[f, f === "salesPaise" ? rupeesToPaise(Number(v[p + f])) : Math.trunc(Number(v[p + f]))]] : [])));

export function Growth() {
  const tool = useTool((api, id) => api.growthView(id)), { api, id, t, data, busy, run } = tool, [edit, setEdit] = useState(false);
  const now = data?.months.find((m) => !m.complete), full = data?.months.find((m) => m.complete);
  return (
    <Page tool={tool}>{data && <><Text style={s.muted}>{t("growthHelp")}</Text>
      {!edit ? <Button quiet label={t("editBefore")} onPress={() => setEdit(true)} /> : <><Text style={s.muted}>{t("leaveUnknown")}</Text><Form busy={busy} submit={t("save")} close={() => setEdit(false)}
        ask={data.shown.flatMap((f): Ask[] => [{ key: `b_${f}`, label: `${t(`fig_${f}`)}: ${t("beforeStart")}`, kind: "number", optional: true, value: asTyped(f, data.before[f]) }, { key: `g_${f}`, label: `${t(`fig_${f}`)}: ${t("target")}`, kind: "number", optional: true, value: asTyped(f, data.targets[f]) }])}
        onSubmit={async (v) => { if (await run(() => api.saveBaseline(id, { figures: read(v, "b_"), targets: read(v, "g_") }))) setEdit(false); }} /></>}
      {!Object.keys(data.before).length && !edit && <Empty>{t("noBefore")}</Empty>}
      {data.shown.map((f) => { const was = data.before[f], is = full?.figures[f], up = was === undefined || is === undefined ? 0 : better(f, was, is); return (
        <Card key={f}><Text style={s.strong}>{t(`fig_${f}`)}</Text><Row a={t("beforeStart")} b={figureText(f, was)} /><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}><Text style={[s.text, { flexShrink: 1 }]}>{t("fullMonth")}</Text><Text style={[s.strong, { color: up > 0 ? C.brand : up < 0 ? C.bad : C.ink }]}>{figureText(f, is)}</Text></View><Row a={`${t("thisMonth")}, ${t("soFar")}`} b={figureText(f, now?.figures[f])} /><Row a={t("target")} b={figureText(f, data.targets[f])} /></Card>); })}
      {!full && <Text style={s.muted}>{t("noFullMonth")}</Text>}
      <Head>{t("funnelTitle")}</Head><Card>{(["visits", "enquiries", "customers", "repeat"] as const).map((k) => <Row key={k} a={t(`fu_${k}`)} b={data.funnel[k].toLocaleString("en-IN")} strong />)}</Card>
      <Head>{t("sourcesTitle")}</Head>{!data.sources.length ? <Empty>{t("noSources")}</Empty> : <Card>{data.sources.map((x) => <View key={x.medium}><Row a={t(x.medium === "unknown" ? "m_other" : `m_${x.medium}`)} b={formatPaise(x.salesPaise)} strong /><Text style={s.muted}>{t("visits")}: {x.visits}. {t("fu_enquiries")}: {x.enquiries}</Text></View>)}</Card>}
    </>}</Page>
  );
}
export function Discovery() {
  const tool = useTool((api, id) => api.discovery(id)), { api, id, t, locale, data, busy, run } = tool, [open, setOpen] = useState<"details" | "look" | null>(null), [asked, setAsked] = useState("");
  const d = data?.details, missing = data?.checks.filter((c) => !c.ok) ?? [], ready = data?.checks.filter((c) => c.ok) ?? [];
  return (
    <Page tool={tool}>{data && d && <><Text style={s.muted}>{t("discoveryHelp")}</Text>{data.url && <Button quiet label={t("openSite")} onPress={() => void Linking.openURL(data.url!)} />}
      {missing.length > 0 && <><Head>{t("toFix")} ({missing.length})</Head><Card tone="wait">{missing.map((c) => <View key={c.id}><Text style={s.text}>{t(`dc_${c.id}`)}</Text><State tone={c.by === "owner" ? "wait" : "plain"}>{t(c.by === "owner" ? "byYou" : "byTeam")}</State></View>)}</Card></>}
      <Head>{t("checksDone")} ({ready.length})</Head><Card>{ready.map((c) => <Text key={c.id} style={s.text}>✓ {t(`dc_${c.id}`)}</Text>)}</Card>
      {open === "details" ? <><Text style={s.muted}>{t("detailsShown")}</Text><Form busy={busy} submit={t("save")} close={() => setOpen(null)} ask={[
        { key: "phone", label: t("phone"), kind: "phone", value: d.phone, optional: true }, { key: "whatsapp", label: t("whatsappNumber"), kind: "phone", value: d.whatsapp, optional: true }, { key: "email", label: t("email"), kind: "email", value: d.email, optional: true }, { key: "address", label: t("address"), value: d.address, optional: true, max: 400 }, { key: "city", label: t("city"), value: d.city, optional: true }, { key: "areas", label: t("areasServed"), value: d.areas.join(", "), optional: true, max: 1000 },
        { key: "about", label: t("aboutYou"), kind: "area", value: d.about, optional: true, max: 1000 }, { key: "mapsUrl", label: t("mapsLink"), value: d.mapsUrl, optional: true, max: 500 }, { key: "googleReviewUrl", label: t("reviewLink"), value: d.googleReviewUrl, optional: true, max: 500 },
        ...DAYS.flatMap((x): Ask[] => { const h = d.hours[x], name = dayName(locale, x); return [{ key: `o_${x}`, label: `${name}: ${t("opensAt")}`, kind: "time", value: h?.open ?? "", optional: true }, { key: `c_${x}`, label: `${name}: ${t("closesAt")}`, kind: "time", value: h?.close ?? "", optional: true }]; })]}
        onSubmit={async (v) => { const hours = { ...d.hours }; for (const x of DAYS) { if (v[`o_${x}`] && v[`c_${x}`]) hours[x] = { open: v[`o_${x}`]!, close: v[`c_${x}`]! }; else if (hours[x]) hours[x] = null; }
          if (await run(() => api.saveDetails(id, { phone: v.phone, whatsapp: v.whatsapp, email: v.email, address: v.address, city: v.city, areas: v.areas!.split(",").map((a) => a.trim()).filter(Boolean), about: v.about, mapsUrl: v.mapsUrl, googleReviewUrl: v.googleReviewUrl, hours }))) setOpen(null); }} /></> : <Button label={t("yourDetails")} onPress={() => setOpen("details")} />}
      {open === "look" ? <><Text style={s.muted}>{t("lookHelp")}</Text>{data.questions.map((q) => <Button key={q} quiet label={q} onPress={() => setAsked(q)} />)}
        <Form key={asked} busy={busy} submit={t("saveLook")} close={() => setOpen(null)} ask={[{ key: "question", label: t("questionAsked"), value: asked }, { key: "place", label: t("whereLooked"), kind: "choice", options: SEARCH_PLACES.map((p) => ({ value: p, label: t(`sp_${p}`) })) }, { key: "found", label: t("wasFound"), kind: "switch" }, { key: "position", label: t("atPlace"), kind: "number", optional: true }, { key: "note", label: t("notes"), optional: true, max: 500 }]}
          onSubmit={async (v) => { if (await run(() => api.addSearchCheck(id, { place: v.place, question: v.question, found: v.found === "1", position: v.found === "1" && v.position ? Math.trunc(Number(v.position)) : null, note: v.note }))) { setOpen(null); setAsked(""); } }} /></> : <Button label={t("lookUp")} onPress={() => setOpen("look")} />}
      {data.searches.map((x) => <Card key={x.id}><Text style={s.strong}>{x.question}</Text><Text style={s.muted}>{t(`sp_${x.place}`)}, {shownDay(x.checkedOn)}</Text><State tone={x.found ? "good" : "bad"}>{x.found ? `${t("wasFound")}${x.position ? ` (${x.position})` : ""}` : t("notFoundThere")}</State>{!!x.note && <Text style={s.text}>{x.note}</Text>}</Card>)}
      <Head>{t("arrivals")}</Head><Text style={s.muted}>{t("arrivalsHelp")}</Text>{!data.visits.length ? <Empty>{t("noSources")}</Empty> : <Card>{data.visits.map((v) => <View key={v.medium}><Row a={t(`m_${v.medium}`)} b={v.now} strong /><Text style={s.muted}>{t("daysBefore")}: {v.before}</Text></View>)}</Card>}
      {data.site.first && data.site.last && <><Head>{t("siteScore")}</Head><Card><Row a={t("firstCheck")} b={`${data.site.first.score} / 100`} /><Row a={t("lastCheck")} b={`${data.site.last.score} / 100`} strong /></Card></>}
    </>}</Page>
  );
}
export function Features() {
  const tool = useTool((api, id) => api.switches(id)), { api, id, t, data, busy, run } = tool;
  return (
    <Page tool={tool}>{data && <><Text style={s.muted}>{t("featuresHelp")}</Text>{SWITCH_GROUPS.map((g) => ({ ...g, keys: g.keys.filter((k) => !data.closed.includes(k)) })).filter((g) => g.keys.length > 0).map((g) => <View key={g.id} style={{ gap: 12 }}><Head>{t(`swg_${g.id}`)}</Head>{g.keys.map((k) => { const on = data.on.includes(k), needs = SWITCH_NEEDS[k]; return (
      <Card key={k}><Text style={s.strong}>{t(`sw_${k}`)}</Text><Text style={s.muted}>{t(`swh_${k}`)}</Text>{!on && needs && !data.on.includes(needs) && <Text style={s.text}>{t("needsOther")} {t(`sw_${needs}`)}</Text>}
        {on ? <State tone="good">{t("isOn")}</State> : data.asked.includes(k) ? <State tone="wait">{t("asked")}</State> : <Button quiet busy={busy} label={t("askOn")} onPress={() => void run(() => api.askSwitch(id, k))} />}</Card>); })}</View>)}</>}</Page>
  );
}
