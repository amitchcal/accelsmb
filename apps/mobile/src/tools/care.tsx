import { useState } from "react";
import { Text, View } from "react-native";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { dayText, formatPaise, when, type CustomerFile, type Report } from "@accelsmb/core";
import { useSession } from "@/session";
import { Button, C, Choices, Input, s } from "@/ui";
import { Card, Empty, Form, Head, OutletPick, Page, Picture, Row, State, Who, myOutlets, useTool } from "./kit";

export function Files() {
  const tool = useTool((api, id) => api.files(id)), { api, id, t, data, busy, run } = tool;
  return <Page tool={tool}>{data?.length === 0 && <Empty>{t("noFiles")}</Empty>}{data?.map((f) => <FileCard key={`${f.id}${f.status}`} file={f} busy={busy} decide={(status, reading) => run(() => api.reviewFile(id, f.id, { status, reading }))} />)}</Page>;
}
function FileCard({ file: f, busy, decide }: { file: CustomerFile; busy: boolean; decide: (s: "approved" | "refused", reading: string) => unknown }) {
  const { me, t, locale } = useSession(), [reading, setReading] = useState(f.reading), [open, setOpen] = useState(f.status === "new"), report = f.kind === "report";
  return (
    <Card tone={f.status === "new" && !report ? "wait" : undefined}><Text style={s.strong}>{t(`fk_${f.kind}`)}{f.orderNumber ? ` #${f.orderNumber}` : ""}</Text><Who leadId={f.leadId}>{f.name || f.phone || ""}</Who><Text style={s.muted}>{when(f.createdAt, locale)}</Text>
      {!report && <State tone={f.status === "new" ? "wait" : f.status === "approved" ? "good" : "bad"}>{t(`fs_${f.status}`)}</State>}
      {f.mime.startsWith("image/") && (open ? <Picture path={`/tenants/${me?.tenantId}/files/${f.id}`} label={t(`fk_${f.kind}`)} /> : <Button quiet label={t("openPicture")} onPress={() => setOpen(true)} />)}
      {f.status === "new" && !report ? <><Input label={t("fileReading")} value={reading} onChangeText={setReading} multiline maxLength={4000} /><Text style={s.muted}>{t("readingHelp")}</Text><Button busy={busy} label={t("approve")} onPress={() => void decide("approved", reading)} /><Button quiet busy={busy} label={t("refuse")} onPress={() => void decide("refused", reading)} /></> : !!f.reading && <Text style={s.text}>{f.reading}</Text>}</Card>
  );
}
export function Batches() {
  const { me } = useSession(), [picked, setPicked] = useState(me?.outletId ?? ""), [adding, setAdding] = useState(false), [counting, setCounting] = useState<string | null>(null);
  const tool = useTool(async (api, id) => { const outlets = await myOutlets(api, id, me?.outletId), outlet = picked || outlets[0]?.id || "", [stock, items] = await Promise.all([api.stockLevels(id, outlet), api.catalog(id)]); return { ...stock, items, outlets, outlet }; }, picked), { api, id, t, locale, data, busy, run } = tool;
  return (
    <Page tool={tool}>{data && <><OutletPick value={data.outlet} outlets={data.outlets} onChange={setPicked} />
      {adding ? <Form busy={busy} submit={t("addBatch")} close={() => setAdding(false)} ask={[{ key: "item", label: t("itemName"), kind: "choice", options: data.items.map((i) => ({ value: i.id, label: i.name })) }, { key: "qty", label: t("quantity"), kind: "number" }, { key: "batch", label: t("batchNo"), optional: true, max: 60 }, { key: "expires", label: t("expiresOn"), kind: "date", optional: true }]} onSubmit={async (v) => { if (await run(() => api.addBatch(id, { outletId: data.outlet, itemId: v.item, batch: v.batch, expiresOn: v.expires || null, quantity: Number(v.qty) }))) setAdding(false); }} /> : <Button label={t("addBatch")} onPress={() => setAdding(true)} />}
      {data.levels.some((l) => l.low) && <><Head>{t("lowStock")}</Head><Card tone="wait">{data.levels.filter((l) => l.low).map((l) => <Row key={l.itemId} strong a={l.name} b={l.quantity} />)}</Card></>}
      {data.batches.length === 0 && <Empty>{t("noBatches")}</Empty>}
      {data.batches.map((b) => <Card key={b.id}><Row strong a={b.name} b={b.quantity} />{b.expiresOn && b.daysLeft !== null && <State tone={b.daysLeft < 0 ? "bad" : b.daysLeft <= 30 ? "wait" : "plain"}>{b.daysLeft < 0 ? t("expired") : `${t("expiresOn")} ${dayText(b.expiresOn, locale)}`}</State>}{!!b.batch && <Text style={s.muted}>{b.batch}</Text>}
        {counting === b.id ? <Form busy={busy} submit={t("save")} close={() => setCounting(null)} ask={[{ key: "qty", label: t("quantity"), kind: "number", value: String(b.quantity) }]} onSubmit={async (v) => { if (await run(() => api.countBatch(id, b.id, Number(v.qty)))) setCounting(null); }} /> : <Button quiet label={t("correctCount")} onPress={() => setCounting(b.id)} />}</Card>)}</>}
    </Page>
  );
}
export function Google() {
  const tool = useTool((api, id) => api.google(id)), { api, id, t, locale, data, busy, run } = tool, [writing, setWriting] = useState(false);
  const tone = (x: string) => (x === "posted" ? "good" : x === "failed" || x === "cancelled" ? "bad" : x === "test" ? "plain" : "wait");
  return (
    <Page tool={tool}>{data && <>{!data.connected && <Text style={[s.panel, s.text, { backgroundColor: C.goldTint, borderColor: C.gold }]}>{t("googleOff")}</Text>}{!!data.error && <Text style={s.bad}>{data.error}</Text>}
      {writing ? <Form busy={busy} submit={t("save")} close={() => setWriting(false)} ask={[{ key: "summary", label: t("message"), kind: "area", max: 1500 }, { key: "target", label: t("linkTarget"), kind: "choice", options: (["site", "order", "book"] as const).map((k) => ({ value: k, label: t(`lt_${k}`) })) }]} onSubmit={async (v) => { if (await run(() => api.createPost(id, { summary: v.summary!, linkTarget: v.target! }))) setWriting(false); }} /> : !data.inCalendar && <Button label={t("newPost")} onPress={() => setWriting(true)} />}
      {data.connected && data.place && <Button quiet busy={busy} label={t("pushHours")} onPress={() => void run(() => api.pushHours(id))} />}
      <Head>{t("reviews")}</Head>{data.reviews.length === 0 && <Empty>{t("noGoogleReviews")}</Empty>}
      {data.reviews.map((r) => <Card key={`${r.id}${r.status}`} tone={r.rating <= 3 && r.status !== "posted" ? "bad" : undefined}><Row strong a={`${r.rating} / 5, ${r.author}`} b="" /><State tone={tone(r.status)}>{t(`gs_${r.status}`)}</State><Text style={s.muted}>{when(r.reviewedAt, locale)}</Text>{!!r.comment && <Text style={s.text}>{r.comment}</Text>}{!!r.error && <Text style={s.bad}>{r.error}</Text>}
        <Form busy={busy} submit={t("sendAnswer")} ask={[{ key: "reply", label: t("yourAnswer"), kind: "area", value: r.reply, max: 4000 }]} onSubmit={(v) => run(() => api.googleReply(id, r.id, v.reply!))} /></Card>)}
      <Head>{t("posts")}</Head>{data.inCalendar && <Text style={s.text}>{t("co_googleHere")}</Text>}{data.posts.length === 0 && <Empty>{t("noPosts")}</Empty>}
      {data.posts.map((p) => <Card key={`${p.id}${p.status}`}><State tone={tone(p.status)}>{t(`gs_${p.status}`)}</State>{!data.inCalendar && (p.status === "draft" || p.status === "failed") ? <Form busy={busy} submit={t("publish")} ask={[{ key: "summary", label: t("message"), kind: "area", value: p.summary, max: 1500 }]} onSubmit={(v) => run(() => api.publishPost(id, p.id, v.summary))} /> : <Text style={s.text}>{p.summary}</Text>}{!!p.error && <Text style={s.bad}>{p.error}</Text>}</Card>)}</>}
    </Page>
  );
}
export function Reports() {
  const [days, setDays] = useState("30"), [open, setOpen] = useState("");
  const tool = useTool(async (api, id) => { const [reports, sources, board] = await Promise.all([api.reports(id), api.sourceReport(id, Number(days)), api.outletBoard(id, Number(days))]); return { reports, sources, board }; }, days), { t, locale, data } = tool, shown = data?.reports.find((r) => r.id === open) ?? data?.reports[0], most = Math.max(1, ...(data?.sources.map((x) => x.leads) ?? []));
  return (
    <Page tool={tool}>{data && <>{data.reports.length === 0 && <Empty>{t("noReports")}</Empty>}
      {data.reports.length > 1 && <Choices label={t("reports")} value={shown?.id ?? ""} options={data.reports.slice(0, 8).map((r) => ({ value: r.id, label: `${t(r.kind)}, ${dayText(r.data.from, locale)}` }))} onChange={setOpen} />}{shown && <Sheet report={shown} />}
      <Choices label={t("daysWord")} value={days} options={["7", "30", "90"].map((d) => ({ value: d, label: `${d} ${t("daysWord")}` }))} onChange={setDays} />
      <Head>{t("sourcesTitle")}</Head>{data.sources.length === 0 && <Empty>{t("noCustomers")}</Empty>}
      {data.sources.map((x) => <Card key={x.medium}><Text style={s.strong}>{t(`m_${x.medium}`)}</Text><Text style={s.text}>{t("newLeads")}: {x.leads}. {t("orders")}: {x.orders}. {formatPaise(x.salesPaise)}</Text><View style={{ height: 8, borderRadius: 4, backgroundColor: C.brand, width: `${Math.max(2, (x.leads / most) * 100)}%` }} /></Card>)}
      <Head>{t("outletBoard")}</Head>{data.board.outlets.map((o) => <Card key={o.id}><Text style={s.strong}>{o.name}</Text><Row a={t("orders")} b={o.orders} /><Row a={t("directSales")} b={formatPaise(o.directPaise)} /><Row a={t("appSales")} b={formatPaise(o.appsPaise)} /><Row a={t("counterSales")} b={formatPaise(o.counterPaise)} />{o.directShare !== null && <Row a={t("directShare")} b={`${o.directShare}%`} />}{o.acceptSeconds > 0 && <Row a={t("acceptTime")} b={`${o.acceptSeconds} ${t("seconds")}`} />}<Row a={t("lostOrders")} b={o.lost} /><Row a={t("complaints")} b={o.complaints} /></Card>)}</>}
    </Page>
  );
}
function Sheet({ report: r }: { report: Report }) {
  const { t, locale } = useSession(), d = r.data;
  return <Card><Text style={s.strong}>{t(r.kind)}, {dayText(d.from, locale)} – {dayText(d.to, locale)}</Text><Text style={s.muted}>{t("sales")}</Text><Text style={{ fontSize: 34, lineHeight: 46, fontWeight: "700", color: C.ink }}>{formatPaise(d.salesPaise)}</Text>
    {d.commissionSavedPaise > 0 && <Text style={[s.strong, { backgroundColor: C.tint, padding: 12, borderRadius: 8 }]}>{t("commissionSaved")}: {formatPaise(d.commissionSavedPaise)}. {t("commissionHelp")} {d.commissionPercent}%</Text>}
    <Row a={t("newLeads")} b={d.leads} /><Row a={t("chats")} b={d.chats} /><Row a={t("aiReplies")} b={d.aiReplies} /><Row a={t("calls")} b={d.calls} /><Row a={t("recoveredCalls")} b={d.recovered} /><Row a={t("orders")} b={d.orders} /><Row a={t("bookings")} b={d.bookings} /><Row a={t("reviews")} b={d.reviews} />{!!d.averageRating && <Row a={t("averageRating")} b={d.averageRating} />}
    {!!d.content?.length && <><Text style={s.strong}>{t("co_results")}</Text><Text style={s.muted}>{t("co_resultsHelp")}</Text>{d.content.map((c) => <View key={c.id}><Text style={s.strong}>{c.title}</Text><Text style={s.text}>{c.traced ? `${t("co_visits")}: ${c.visits}. ${t("newLeads")}: ${c.leads}. ${t("orders")}: ${c.orders}. ${formatPaise(c.salesPaise)}` : t("co_untraced")}</Text></View>)}</>}</Card>;
}
const asBase64 = async (uri: string) => { const b = await (await fetch(uri)).blob(); return new Promise<{ data: string; type: string }>((done, fail) => { const r = new FileReader(); r.onload = () => done({ data: String(r.result).split(",")[1] ?? "", type: b.type }); r.onerror = () => fail(r.error); r.readAsDataURL(b); }); };
export function Support() {
  const tool = useTool((api, id) => api.requests(id)), { api, id, t, locale, data, busy, run } = tool, [body, setBody] = useState(""), [voice, setVoice] = useState<{ audio: string; audioType: string } | null>(null), [recording, setRecording] = useState(false), [failed, setFailed] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const start = async () => {
    setFailed(false);
    try { if (!(await requestRecordingPermissionsAsync()).granted) throw new Error("not allowed"); await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }); await recorder.prepareToRecordAsync(); recorder.record(); setRecording(true); } catch { setFailed(true); }
  };
  const stop = async () => {
    try { await recorder.stop(); const v = recorder.uri ? await asBase64(recorder.uri) : null; if (v?.data) setVoice({ audio: v.data, audioType: v.type.startsWith("audio/") ? v.type : "audio/mp4" }); else setFailed(true); } catch { setFailed(true); }
    finally { setRecording(false); await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {}); } // so the order bell is loud again
  };
  return (
    <Page tool={tool}><Text style={s.text}>{t("supportHelp")}</Text>
      <View style={[s.panel, { gap: 12, borderColor: C.brand }]}><Input label={t("message")} value={body} onChangeText={setBody} multiline maxLength={2000} />{voice && <><State tone="good">{t("voiceNote")}</State><Button quiet label={t("remove")} onPress={() => setVoice(null)} /></>}{failed && <Text accessibilityRole="alert" style={s.bad}>{t("noMicrophone")}</Text>}
        <Button label={t("sendRequest")} busy={busy || recording} onPress={() => { if (body.trim() || voice) void run(() => api.createRequest(id, { body: body.trim(), ...(voice ?? {}) })).then((ok) => { if (ok) { setBody(""); setVoice(null); } }); }} /><Button quiet label={t(recording ? "stopRecording" : "recordVoice")} onPress={() => void (recording ? stop() : start())} /></View>
      {data?.length === 0 && <Empty>{t("noRequests")}</Empty>}
      {data?.map((q) => <Card key={q.id}><State tone={q.status === "done" ? "good" : "wait"}>{t(`rq_${q.status}`)}</State><Text style={s.muted}>{[q.by, when(q.createdAt, locale)].filter(Boolean).join(", ")}</Text>{!!q.body && <Text style={s.text}>{q.body}</Text>}{q.hasAudio && <Text style={s.muted}>{t("voiceNote")}</Text>}{!!q.answer && <Text style={[s.strong, { backgroundColor: C.tint, padding: 12, borderRadius: 8 }]}>{q.answer}</Text>}</Card>)}
    </Page>
  );
}
