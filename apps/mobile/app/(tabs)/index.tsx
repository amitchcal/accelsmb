import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { formatPaise } from "@accelsmb/core";
import { useSession } from "@/session";
import { canOrder } from "@/alarm";
import { C, Screen, s, useLoad } from "@/ui";

export default function Index() { const { me } = useSession(); return me?.role === "agency_admin" ? <Clients /> : <Home />; }

const big = { fontSize: 28, lineHeight: 38, fontWeight: "700", color: C.ink } as const;
function Home() {
  const { api, me, t } = useSession();
  const router = useRouter();
  const state = useLoad(useCallback(() => api.home(), [api]));
  const h = state.data;
  return (
    <Screen state={state}>{h && <>
      {h.waiting > 0 && <Notice label={t("waitingChats")} count={h.waiting} onPress={() => router.navigate("/inbox")} />}
      {h.tickets > 0 && <Notice bad label={t("openTickets")} count={h.tickets} onPress={() => router.push("/feedback")} />}
      <View style={s.panel}><Text style={s.muted}>{t("leadsToday")}</Text><Text style={{ fontSize: 56, lineHeight: 68, fontWeight: "700", color: C.brand }}>{h.leadsToday}</Text></View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Pressable accessibilityRole="link" disabled={!canOrder(me)} onPress={() => router.navigate("/orders")} style={[s.panel, { flex: 1 }]}><Text style={s.muted}>{t("openOrders")}</Text><Text style={big}>{h.openOrders}</Text></Pressable>
        <Pressable accessibilityRole="link" onPress={() => router.navigate("/stock")} style={[s.panel, { flex: 1 }, h.outOfStock > 0 && { backgroundColor: C.goldTint, borderColor: C.gold }]}>
          <Text style={[s.muted, h.outOfStock > 0 && { color: C.goldInk }]}>{t("outOfStock")}</Text><Text style={big}>{h.outOfStock}<Text style={s.text}> / {h.itemCount}</Text></Text></Pressable>
      </View>
      <View style={[s.panel, { gap: 6 }]}><Text style={s.strong}>{t("dailyBrief")}</Text>
        {!h.brief ? <Text style={s.muted}>{t("briefAt9")}</Text> : ([["newLeads", h.brief.data.leads], ["chats", h.brief.data.chats], ["calls", h.brief.data.calls], ["missedCalls", h.brief.data.missedCalls], ["orders", h.brief.data.orders], ["sales", formatPaise(h.brief.data.salesPaise)], ["reviews", h.brief.data.reviews]] as const).map(([k, v]) => (
          <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={s.muted}>{t(k)}</Text><Text style={s.strong}>{v}</Text></View>))}</View></>}</Screen>
  );
}
const Notice = ({ label, count, bad, onPress }: { label: string; count: number; bad?: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="link" onPress={onPress} style={[s.panel, { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: bad ? C.badTint : C.goldTint, borderColor: bad ? C.bad : C.gold }]}>
    <Text style={[s.strong, { flex: 1, color: bad ? C.bad : C.goldInk }]}>{label}</Text><Text style={[big, { color: bad ? C.bad : C.goldInk }]}>{count}</Text></Pressable>
);
function Clients() {
  const { api, t } = useSession();
  const state = useLoad(useCallback(() => api.health(), [api]));
  const tone = { ok: C.brand, soft: C.gold, hard: C.bad };
  return (
    <Screen state={state}>
      {state.data?.map((c) => (
        <View key={c.id} style={[s.panel, { gap: 6 }]}>
          <Text style={s.strong}>{c.name}</Text>
          {(c.whatsapp === "error" || c.failedWebhooks24h > 0) && <Text style={s.bad}>WhatsApp: {c.failedWebhooks24h} failed in 24 h</Text>}
          <Text style={s.muted}>{t("leadsToday")}: {c.leadsToday}</Text>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: C.tint, overflow: "hidden" }}><View style={{ height: 8, width: `${Math.min(100, c.quotaPercent)}%`, backgroundColor: tone[c.quotaLevel] }} /></View>
          <Text style={s.muted}>{formatPaise(c.spentPaise)} / {formatPaise(c.budgetPaise)} · {c.quotaPercent}%</Text>
        </View>))}
      <Text style={s.muted}>{t("agencyOnly")}</Text>
    </Screen>
  );
}
