import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { Image, Linking, Platform, Share, Text, View } from "react-native";
import { LOCALE_NAMES, PHOTO_LABELS, dayText, formatPaise, istDay, when, type ContentPiece, type ContentView, type PhotoLabel } from "@accelsmb/core";
import { Button, C, Choices, Input, s } from "@/ui";
import { Card, Empty, Head, Page, Picture, State, Toggle, useTool } from "./kit";

const TONE = { idea: "plain", draft: "plain", waiting: "wait", approved: "good", published: "good", failed: "bad", declined: "bad", cancelled: "plain" } as const;
/** What is planned, and the yes or no to what is waiting. Planning and writing are done on the website. */
export function Content() {
  const tool = useTool((api, id) => api.content(id)), { api, id, t, data, busy, run } = tool, today = istDay(), list = data?.pieces ?? [];
  const waiting = list.filter((p) => p.status === "waiting"), over = (p: ContentPiece) => ["published", "cancelled"].includes(p.status) || (p.status === "declined" && p.day < today), rest = [...list.filter((p) => p.status !== "waiting" && !over(p)), ...list.filter(over).reverse().slice(0, 20)];
  const ready = waiting.filter((p) => p.opened && !p.notReady.length);
  return (
    <Page tool={tool}>{data && <><Text style={s.muted}>{t("co_intro")}</Text><Head>{t("co_waiting")}</Head>
      {waiting.length === 0 && <Empty>{t("co_noneWaiting")}</Empty>}{waiting.map((p) => <Piece key={p.id} p={p} tool={tool} />)}
      {ready.length > 1 && <Button busy={busy} label={`${t("co_approveAll")} (${ready.length})`} onPress={() => void run(() => api.decideContent(id, ready.map((p) => ({ id: p.id, version: p.version })), true))} />}
      {data.canShare && <Photos view={data} tool={tool} />}
      <Head>{t("co_calendar")}</Head>{rest.length === 0 && <Empty>{t("co_none")}</Empty>}{rest.map((p) => <Piece key={p.id} p={p} tool={tool} />)}</>}
    </Page>
  );
}
function Piece({ p, tool }: { p: ContentPiece; tool: Pick<ReturnType<typeof useTool>, "api" | "id" | "t" | "locale" | "busy" | "run"> }) {
  const { api, id, t, locale, busy, run } = tool, [open, setOpen] = useState(false), [why, setWhy] = useState<string | null>(null), [url, setUrl] = useState("");
  const waiting = p.status === "waiting", version = [{ id: p.id, version: p.version }], stale = p.problems.length > 0;
  const show = () => { if (!open && waiting && !p.opened) void run(() => api.openContent(id, p.id, p.version), "co_readNow"); setOpen(!open); };
  return (
    <Card tone={waiting ? "wait" : undefined}><Text style={s.strong}>{p.title}</Text><Text style={s.muted}>{[t(`ch_${p.channel}`), t(`co_${p.kind}`), dayText(p.day, locale), ...(p.locale !== "en" ? [LOCALE_NAMES[p.locale]] : [])].join(", ")}</Text><State tone={TONE[p.status]}>{t(`co_${p.status}`)}</State>{p.late && <State tone="bad">{t("co_late")}</State>}
      {!!p.decisionNote && <Text style={s.text}>{t("co_ownerSaid")}: {p.decisionNote}</Text>}
      {open && <View style={{ backgroundColor: C.tint, borderRadius: 14, padding: 12, gap: 10 }}>{p.photo && <Picture key={p.photo.id} path={`/tenants/${id}/content/${p.id}/photo`} label={p.photo.alt} />}{p.more.map((m) => <Picture key={m.id} path={`/tenants/${id}/content/${p.id}/photo?photo=${m.id}`} label={m.alt} />)}{p.page && <><Text style={s.muted}>{p.page.description}</Text>{p.page.service && <Text style={s.text}>{p.page.area?.name}. {t(`sv_${p.page.service.how}`)} {p.page.service.outlet}, {p.page.service.km.toFixed(1)} km{p.page.service.feePaise !== null ? `, ${formatPaise(p.page.service.feePaise)}` : ""}</Text>}{p.page.area?.facts.map((f) => <Text key={f} style={s.text}>• {f}</Text>)}</>}<Text style={s.text}>{(p.page?.shown ?? p.body).replace(/^#{1,4}\s+/gm, "").replace(/^[-*]\s+/gm, "• ")}</Text></View>}
      {p.approvedBy && <Text style={s.muted}>{t("co_approvedBy")}: {p.approvedBy}{p.approvedAt ? `, ${when(p.approvedAt, locale)}` : ""}</Text>}
      {p.sent?.state === "failed" && <Text style={s.bad}>{t("co_notSent")}: {p.sent.error}</Text>}{p.sent?.state === "sending" && <Text style={s.muted}>{t("co_sending")}</Text>}{p.sent?.state === "test" && <Text style={s.muted}>{t("co_tried")}</Text>}
      {stale && <Text style={s.bad}>{t("co_changed")}</Text>}
      {!!(p.body || p.photo) && !(waiting && open) && <Button quiet={!waiting} busy={busy} label={t(open ? "co_close" : "co_open")} onPress={show} />}
      {waiting && open && why === null && <><Button busy={busy || !p.opened || p.notReady.length > 0} label={t("approve")} onPress={() => void run(() => api.decideContent(id, version, true))} /><Button quiet busy={busy || !p.opened} label={t("decline")} onPress={() => setWhy("")} /></>}
      {why !== null && <><Input label={t("co_why")} value={why} onChangeText={setWhy} multiline maxLength={500} /><Button busy={busy} label={t("decline")} onPress={() => void run(() => api.decideContent(id, version, false, why.trim())).then((ok) => { if (ok) setWhy(null); })} /><Button quiet label={t("cancel")} onPress={() => setWhy(null)} /></>}
      {p.page?.live && <><State tone="good">{t("co_onSite")}</State>{p.status !== "published" && <Text style={s.muted}>{t("co_oldOnSite")}</Text>}<Button quiet label={p.page.url.replace(/^https?:\/\//, "")} onPress={() => void Linking.openURL(p.page!.url)} /></>}
      {(p.status === "approved" || (p.status === "failed" && !!p.approvedAt)) && !p.page && open && p.sent?.state !== "sending" && <><Text style={s.muted}>{t("co_byYou")}</Text>{!stale && <Button label={t("co_share")} onPress={() => void Share.share({ message: p.body }).catch(() => {})} />}<Input label={`${t("co_postLink")} (${t("optional")})`} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" maxLength={500} /><Button quiet busy={busy} label={t("co_markPosted")} onPress={() => void run(() => api.postedContent(id, p.id, url.trim()))} /></>}
      {!!p.postedUrl && <Button quiet label={t("co_postLink")} onPress={() => void Linking.openURL(p.postedUrl)} />}</Card>
  );
}
/** This week's short list and the form to send a photo with permission (ORG-10). */
function Photos({ view, tool: { api, id, t, busy, run } }: { view: ContentView; tool: Pick<ReturnType<typeof useTool>, "api" | "id" | "t" | "busy" | "run"> }) {
  const [form, setForm] = useState<{ kind: PhotoLabel; label: string } | null>(null), [pic, setPic] = useState<{ uri: string; data: string } | null>(null), [alt, setAlt] = useState(""), [ok, setOk] = useState({ permission: false, people: false, agreed: false });
  const start = (kind: PhotoLabel, label = "") => { setOk({ permission: false, people: false, agreed: false }); setForm({ kind, label: label || (kind === "other" ? "" : view.labels[kind][0] ?? "") }); };
  const pick = async (camera: boolean) => {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return;
    const ask = { mediaTypes: ["images" as const], base64: true, quality: 0.8, exif: false }, r = await (camera ? ImagePicker.launchCameraAsync(ask) : ImagePicker.launchImageLibraryAsync(ask)), a = r.assets?.[0];
    if (a?.base64) setPic({ uri: a.uri, data: a.base64 });
  };
  const send = () => run(() => api.sharePhoto(id, { data: pic!.data, alt: alt.trim(), kind: form!.kind, label: form!.label, permission: ok.permission, hasPeople: ok.people, peopleAgreed: ok.agreed })).then((done) => { if (done) { setForm(null); setPic(null); setAlt(""); } });
  return (
    <><Head>{t("ph_title")}</Head>
      {!form && view.ask.length > 0 && <Card tone="wait"><Text style={s.strong}>{t("ph_ask")}</Text>{view.ask.map((w) => <Button key={w.kind + w.label} quiet label={w.label} onPress={() => start(w.kind, w.label)} />)}</Card>}
      {!form && <Button quiet label={t("ph_send")} onPress={() => start("item")} />}
      {form && <Card><Choices label={t("ph_of")} value={form.kind} options={PHOTO_LABELS.filter((k) => k === "other" || view.labels[k].length).map((k) => ({ value: k, label: t(`ph_${k}`) }))} onChange={(k) => start(k as PhotoLabel)} />
        {form.kind !== "other" && <Choices label={t("ph_which")} value={form.label} options={view.labels[form.kind].map((n) => ({ value: n, label: n }))} onChange={(label) => setForm({ ...form, label })} />}
        {pic && <Image source={{ uri: pic.uri }} accessibilityLabel={t("co_photo")} resizeMode="contain" style={{ width: "100%", height: 220, borderRadius: 8 }} />}
        <Button quiet label={t("ph_choose")} onPress={() => void pick(false)} />{Platform.OS !== "web" && <Button quiet label={t("ph_take")} onPress={() => void pick(true)} />}
        <Input label={t("co_photoAlt")} value={alt} onChangeText={setAlt} maxLength={160} />
        <Toggle label={t("ph_permission")} on={ok.permission} onChange={(permission) => setOk({ ...ok, permission })} /><Toggle label={t("ph_people")} on={ok.people} onChange={(people) => setOk({ ...ok, people })} />{ok.people && <Toggle label={t("ph_agreed")} on={ok.agreed} onChange={(agreed) => setOk({ ...ok, agreed })} />}
        <Text style={s.muted}>{t("ph_private")}</Text>{pic && alt.trim().length >= 2 && ok.permission && (!ok.people || ok.agreed) && <Button busy={busy} label={t("ph_send")} onPress={() => void send()} />}<Button quiet label={t("cancel")} onPress={() => setForm(null)} /></Card>}
      {view.library.length > 0 && <Text style={s.muted}>{view.library.slice(0, 5).map((p) => p.label || p.alt).join(", ")}</Text>}</>
  );
}
