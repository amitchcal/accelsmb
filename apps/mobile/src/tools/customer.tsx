import { useState } from "react";
import { Text, View } from "react-native";
import { ApiError, dayText, formatPaise, timeText, when } from "@accelsmb/core";
import { Button, C, s } from "@/ui";
import { CustomerHoldings } from "./advisor";
import { Card, Form, Head, Note, Row, State, Toggle, useTool } from "./kit";

/** Points and calls have switches of their own. Without them the rest of the page still opens. */
const ifOff = (e: unknown) => { if (e instanceof ApiError && e.code === "switched_off") return null; throw e; };
/** Everything about one customer beyond chats, calls and orders. */
export function CustomerTools({ leadId, hasPhone }: { leadId: string; hasPhone: boolean }) {
  const tool = useTool(async (api, id) => { const [x, r, calls] = await Promise.all([api.leadExtras(id, leadId), api.rewards(id, leadId).catch(ifOff), api.callRequests(id).catch(ifOff)]); return { x, r, calls: calls?.filter((c) => c.leadId === leadId) ?? null }; }, leadId), { api, id, t, locale, data, busy, run, note } = tool, [code, setCode] = useState<string | null>(null);
  if (!data) return tool.state.error ? <Text style={s.bad}>{t(tool.state.error)}</Text> : null;
  const { x, r, calls } = data;
  return (
    <View style={{ gap: 12 }}><Note note={note} t={t} />
      {(x.medium || x.club || x.membership) && <Card>{x.medium && <Text style={s.text}>{t(`m_${x.medium}`)}{x.link ? `, ${x.link}` : ""}</Text>}{x.club && <State tone="good">{t("lt_club")}</State>}{x.membership && <State tone={x.membership.daysLeft < 0 ? "bad" : x.membership.daysLeft <= 7 ? "wait" : "good"}>{x.membership.plan}, {x.membership.daysLeft < 0 ? t("ended") : `${t("validUntil")} ${dayText(x.membership.expiresOn, locale)}`}</State>}</Card>}
      {tool.has("holdings") && tool.can("holdings.use") && <CustomerHoldings leadId={leadId} />}
      {r && <Card><Text style={s.strong}>{t("points")}: {r.points}{r.points > 0 ? ` (${formatPaise(r.valuePaise)})` : ""}</Text>{code && <Text selectable style={[s.strong, { fontSize: 20, lineHeight: 30, backgroundColor: C.tint, padding: 12, borderRadius: 8 }]}>{code}</Text>}<Text style={s.muted}>{t("referralLink")}:</Text><Text selectable style={s.text}>{r.referralUrl}</Text><Text style={s.muted}>{t("friendsJoined")}: {r.referred}</Text></Card>}
      {r && r.points >= r.minRedeem && <Form busy={busy} submit={t("usePoints")} ask={[{ key: "points", label: t("points"), kind: "number", value: String(r.points) }]} onSubmit={(v) => run(async () => setCode((await api.redeem(id, leadId, Number(v.points))).code))} />}
      {x.bookings.length > 0 && <><Head>{t("bookings")}</Head><Card>{x.bookings.map((b) => <Row key={b.id} a={`${b.what}, ${dayText(b.day, locale)}${b.startsAt ? `, ${timeText(b.startsAt, locale)}` : ""}`} b={t(`ap_${b.status}`)} />)}</Card></>}
      {x.bills.length > 0 && <><Head>{t("bills")}</Head><Card>{x.bills.map((b) => <Row key={b.id} a={`${t(`bill_${b.kind}`)} ${b.number}, ${b.title}`} b={`${formatPaise(b.totalPaise)}, ${t(`bs_${b.status}`)}`} />)}</Card></>}
      {x.files.length > 0 && <><Head>{t("files")}</Head><Card>{x.files.map((f) => <Row key={f.id} a={t(`fk_${f.kind}`)} b={when(f.at, locale)} />)}</Card></>}
      {tool.has("progress") && <><Head>{t("progress")}</Head>{x.progress.length > 0 && <Card>{x.progress.map((p, i) => <Row key={i} a={p.title} b={p.score === null ? "" : `${p.score}${p.outOf ? ` / ${p.outOf}` : ""}`} />)}</Card>}
        <Form key={x.progress.length} busy={busy} submit={t("addProgress")} ask={[{ key: "title", label: t("testTitle"), max: 160 }, { key: "score", label: t("score"), kind: "number", optional: true }, { key: "of", label: t("outOf"), kind: "number", optional: true }, { key: "note", label: t("notes"), optional: true, max: 1000 }, { key: "tell", label: t("tellParent"), kind: "switch", value: "1" }]} onSubmit={(v) => run(() => api.addProgress(id, leadId, { title: v.title, score: v.score ? Number(v.score) : null, outOf: v.of ? Number(v.of) : null, note: v.note, tellParent: v.tell === "1" }))} />
        <Form busy={busy} submit={t("save")} ask={[{ key: "parent", label: t("parentPhone"), kind: "phone", value: x.guardianPhone ?? "", optional: true }]} onSubmit={(v) => run(() => api.setGuardian(id, leadId, v.parent || null))} /></>}
      <Head>{t("permissions")}</Head><Card><Toggle label={t("callConsent")} on={x.callConsent} busy={busy} onChange={(callConsent) => void run(() => api.setConsent(id, leadId, { callConsent }))} /><Toggle label={t("dnd")} on={x.dnd} busy={busy} onChange={(dnd) => void run(() => api.setConsent(id, leadId, { dnd }))} /></Card>
      <Form busy={busy} submit={t("save")} ask={[{ key: "email", label: t("email"), kind: "email", value: x.email ?? "", optional: true }, { key: "basis", label: t("emailBasis"), value: x.emailBasis ?? "", optional: true }]} onSubmit={(v) => run(() => api.setConsent(id, leadId, { email: v.email ?? "", emailBasis: v.basis || null }))} />
      {hasPhone && calls && <><Head>{t("scheduleCall")}</Head>{calls.length > 0 && <Card>{calls.map((c) => <Row key={c.id} a={c.purpose} b={t(`cq_${c.status}`)} />)}</Card>}{x.callConsent && !x.dnd ? <Form key={calls.length} busy={busy} submit={t("call")} ask={[{ key: "purpose", label: t("callPurpose"), max: 300 }]} onSubmit={(v) => run(() => api.requestCall(id, { leadId, purpose: v.purpose! }))} /> : <Text style={s.muted}>{t("noCallAllowed")}</Text>}</>}
    </View>
  );
}
