import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { formatPaise } from "@accelsmb/core";
import { useSession } from "@/session";
import { C, Screen, s, useLoad } from "@/ui";

export default function Index() { const { me } = useSession(); return me?.role === "agency_admin" ? <Clients /> : <Home />; }

const big = { fontSize: 28, lineHeight: 38, fontWeight: "700", color: C.ink } as const;
function Home() {
  const { api, t } = useSession();
  const router = useRouter();
  const state = useLoad(useCallback(() => api.home(), [api]));
  const h = state.data;
  return (
    <Screen state={state}>{h && <>
      <View style={s.panel}><Text style={s.muted}>{t("leadsToday")}</Text><Text style={{ fontSize: 56, lineHeight: 68, fontWeight: "700", color: C.brand }}>{h.leadsToday}</Text></View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={[s.panel, { flex: 1 }]}><Text style={s.muted}>{t("openOrders")}</Text><Text style={big}>{h.openOrders}</Text></View>
        <Pressable accessibilityRole="link" onPress={() => router.navigate("/stock")} style={[s.panel, { flex: 1 }, h.outOfStock > 0 && { backgroundColor: C.goldTint, borderColor: C.gold }]}>
          <Text style={[s.muted, h.outOfStock > 0 && { color: C.goldInk }]}>{t("outOfStock")}</Text><Text style={big}>{h.outOfStock}<Text style={s.text}> / {h.itemCount}</Text></Text></Pressable>
      </View></>}</Screen>
  );
}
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
