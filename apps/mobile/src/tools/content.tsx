import { useState } from "react";
import { Linking, Share, Text, View } from "react-native";
import { dayText, istDay, when, type ContentPiece } from "@accelsmb/core";
import { Button, C, Input, s } from "@/ui";
import { Card, Empty, Head, Page, Picture, State, useTool } from "./kit";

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
      <Head>{t("co_calendar")}</Head>{rest.length === 0 && <Empty>{t("co_none")}</Empty>}{rest.map((p) => <Piece key={p.id} p={p} tool={tool} />)}</>}
    </Page>
  );
}
function Piece({ p, tool }: { p: ContentPiece; tool: Pick<ReturnType<typeof useTool>, "api" | "id" | "t" | "locale" | "busy" | "run"> }) {
  const { api, id, t, locale, busy, run } = tool, [open, setOpen] = useState(false), [why, setWhy] = useState<string | null>(null), [url, setUrl] = useState("");
  const waiting = p.status === "waiting", version = [{ id: p.id, version: p.version }], stale = p.problems.length > 0;
  const show = () => { if (!open && waiting && !p.opened) void run(() => api.openContent(id, p.id, p.version), "co_readNow"); setOpen(!open); };
  return (
    <Card tone={waiting ? "wait" : undefined}><Text style={s.strong}>{p.title}</Text><Text style={s.muted}>{[t(`ch_${p.channel}`), t(`co_${p.kind}`), dayText(p.day, locale)].join(", ")}</Text><State tone={TONE[p.status]}>{t(`co_${p.status}`)}</State>{p.late && <State tone="bad">{t("co_late")}</State>}
      {!!p.decisionNote && <Text style={s.text}>{t("co_ownerSaid")}: {p.decisionNote}</Text>}
      {open && <View style={{ backgroundColor: C.tint, borderRadius: 14, padding: 12, gap: 10 }}>{p.photo && <Picture key={p.photo.id} path={`/tenants/${id}/content/${p.id}/photo`} label={p.photo.alt} />}<Text style={s.text}>{p.body}</Text></View>}
      {p.approvedBy && <Text style={s.muted}>{t("co_approvedBy")}: {p.approvedBy}{p.approvedAt ? `, ${when(p.approvedAt, locale)}` : ""}</Text>}
      {stale && <Text style={s.bad}>{t("co_changed")}</Text>}
      {!!(p.body || p.photo) && !(waiting && open) && <Button quiet={!waiting} busy={busy} label={t(open ? "co_close" : "co_open")} onPress={show} />}
      {waiting && open && why === null && <><Button busy={busy || !p.opened || p.notReady.length > 0} label={t("approve")} onPress={() => void run(() => api.decideContent(id, version, true))} /><Button quiet busy={busy || !p.opened} label={t("decline")} onPress={() => setWhy("")} /></>}
      {why !== null && <><Input label={t("co_why")} value={why} onChangeText={setWhy} multiline maxLength={500} /><Button busy={busy} label={t("decline")} onPress={() => void run(() => api.decideContent(id, version, false, why.trim())).then((ok) => { if (ok) setWhy(null); })} /><Button quiet label={t("cancel")} onPress={() => setWhy(null)} /></>}
      {p.status === "approved" && open && <><Text style={s.muted}>{t("co_byYou")}</Text>{!stale && <Button label={t("co_share")} onPress={() => void Share.share({ message: p.body }).catch(() => {})} />}<Input label={`${t("co_postLink")} (${t("optional")})`} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" maxLength={500} /><Button quiet busy={busy} label={t("co_markPosted")} onPress={() => void run(() => api.postedContent(id, p.id, url.trim()))} /></>}
      {!!p.postedUrl && <Button quiet label={t("co_postLink")} onPress={() => void Linking.openURL(p.postedUrl)} />}</Card>
  );
}
