import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { LEAD_STAGES, errorKey, formatPaise, when, type MessageKey } from "@accelsmb/core";
import { ChatRows } from "@/chat-rows";
import { useSession } from "@/session";
import { CustomerTools } from "@/tools/customer";
import { Button, C, Dial, Input, Screen, s, useLoad } from "@/ui";

export default function Customer() {
  const { api, me, t, locale } = useSession(), { id } = useLocalSearchParams<{ id: string }>(), tenantId = me?.tenantId ?? "";
  const state = useLoad(useCallback(() => api.lead(tenantId, id), [api, tenantId, id])), l = state.data;
  // null means "not touched", so a refresh never wipes what is being typed
  const [name, setName] = useState<string | null>(null), [notes, setNotes] = useState<string | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState<{ ok: boolean; key: MessageKey } | null>(null);
  const act = async (work: () => Promise<unknown>, ok: MessageKey) => { setBusy(true); setNote(null); try { await work(); state.setData(await api.lead(tenantId, id)); setNote({ ok: true, key: ok }); return true; } catch (e) { setNote({ ok: false, key: errorKey(e) }); return false; } finally { setBusy(false); } };
  const heading = (k: MessageKey) => <Text accessibilityRole="header" style={[s.strong, { fontSize: 19, lineHeight: 28, marginTop: 8 }]}>{t(k)}</Text>;
  const row = { flexDirection: "row", justifyContent: "space-between", gap: 12 } as const;
  return (
    <Screen state={state}>{l && <>
      <View><Text accessibilityRole="header" style={{ fontSize: 24, lineHeight: 34, fontWeight: "700", color: C.ink }}>{l.name || l.phone}</Text>{l.phone && <Dial phone={l.phone} />}</View>
      {l.optedOut && <Text style={[s.panel, s.strong, { backgroundColor: C.goldTint, borderColor: C.gold, color: C.goldInk }]}>{t("optedOut")}</Text>}
      {note && <Text accessibilityRole="alert" style={note.ok ? [s.strong, { color: C.brand }] : s.bad}>{t(note.key)}</Text>}
      <View style={[s.panel, { gap: 12 }]}><Text style={s.strong}>{t("stage")}</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{LEAD_STAGES.map((k) => { const on = l.stage === k; return (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} disabled={busy} onPress={() => void act(() => api.updateLead(tenantId, id, { stage: k }), "saved")} style={[s.button, { borderWidth: 1, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.tint : C.panel }]}><Text style={[s.text, on && { color: C.brand, fontWeight: "700" }]}>{t(`stage_${k}`)}</Text></Pressable>); })}</View>
        <Input label={t("name")} value={name ?? l.name} onChangeText={setName} maxLength={120} /><Input label={t("notes")} value={notes ?? l.notes} onChangeText={setNotes} multiline maxLength={4000} />
        <Button label={t("save")} busy={busy} onPress={() => void act(() => api.updateLead(tenantId, id, { name: name ?? l.name, notes: notes ?? l.notes }), "saved").then((ok) => { if (ok) { setName(null); setNotes(null); } })} /></View>
      {l.chats.length > 0 && <>{heading("chats")}<ChatRows chats={l.chats} /></>}
      {l.calls.length > 0 && <>{heading("calls")}{l.calls.map((c) => <View key={c.id} style={[s.panel, { gap: 4 }]}><View style={row}><Text style={c.outcome === "missed" ? s.bad : s.strong}>{t(c.outcome === "missed" ? "callMissed" : "callAnswered")}</Text><Text style={s.muted}>{when(c.createdAt, locale)}</Text></View>{c.recovered && <Text style={s.text}>{t("callRecovered")}</Text>}{!!c.summary && <Text style={s.text}>{c.summary}</Text>}{!!c.transcript && <Text style={s.muted}>{c.transcript}</Text>}</View>)}</>}
      {l.orders.length > 0 && <>{heading("orders")}{l.orders.map((o) => <View key={o.id} style={[s.panel, row]}><Text style={s.text}>#{o.orderNumber}, {when(o.createdAt, locale)}</Text><Text style={s.strong}>{formatPaise(o.totalPaise)}</Text></View>)}</>}
      {l.followups.length > 0 && <>{heading("followups")}<View style={[s.panel, { gap: 6 }]}>{l.followups.map((f) => <View key={f.step} style={row}><Text style={s.text}>{when(f.dueAt, locale)}</Text><Text style={s.strong}>{t(f.status === "scheduled" ? "followupScheduled" : f.status === "sent" ? "followupSent" : "followupCancelled")}</Text></View>)}</View></>}
      {heading("reviews")}{l.reviews.map((r) => <View key={r.id} style={s.panel}><Text style={s.strong}>{r.rating ? `${r.rating} / 5` : t("reviewAsked")}</Text>{!!r.comment && <Text style={s.text}>{r.comment}</Text>}</View>)}
      <Button quiet busy={busy} label={t("askReview")} onPress={() => void act(() => api.askReview(tenantId, id), "reviewAsked")} />
      <CustomerTools leadId={id} hasPhone={!!l.phone} />
    </>}</Screen>
  );
}
