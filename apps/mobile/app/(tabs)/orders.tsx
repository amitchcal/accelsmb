import { useCallback, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { errorKey, formatPaise, isFinished, mainStep, moneyKey, when, type MessageKey, type OrderSummary, type Outlet } from "@accelsmb/core";
import { useOrdersChanged } from "@/alarm";
import { useSession } from "@/session";
import { Button, C, Screen, s, useLoad } from "@/ui";

export default function Orders() {
  const { api, me, t, locale } = useSession(), router = useRouter(), ordersChanged = useOrdersChanged(), tenantId = me?.tenantId ?? "";
  const state = useLoad(useCallback(async () => { const [orders, outlets] = await Promise.all([api.orders(tenantId), api.outlets(tenantId)]); return { orders, outlets: outlets.filter((o) => o.isActive) }; }, [api, tenantId]), 5);
  const [busy, setBusy] = useState<string | null>(null), d = state.data;
  const act = async (id: string, work: () => Promise<unknown>) => { setBusy(id); let failed: MessageKey | null = null; try { await work(); } catch (e) { failed = errorKey(e); } ordersChanged(); await state.refresh(); if (failed) state.setError(failed); setBusy(null); };
  const accept = (o: Outlet, on: boolean) => { state.setData((x) => x && { ...x, outlets: x.outlets.map((y) => (y.id === o.id ? { ...y, accepting: on } : y)) }); void act(o.id, () => api.setAccepting(tenantId, o.id, on)); };
  const open = d?.orders.filter((o) => !isFinished(o.status)) ?? [], done = d?.orders.filter((o) => isFinished(o.status)) ?? [], many = (d?.outlets.length ?? 0) > 1;
  const card = (o: OrderSummary) => {
    const step = mainStep(o), ring = o.status === "ACKNOWLEDGED", ended = o.status === "REJECTED" || o.status === "CANCELLED", money = moneyKey(o), view = () => router.push({ pathname: "/order/[id]", params: { id: o.id } });
    return (
      <View key={o.id} style={[s.panel, { gap: 12 }, ring && { backgroundColor: C.goldTint, borderColor: C.gold }]}>
        <Pressable accessibilityRole="link" onPress={view} style={{ gap: 2 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}><Text style={[s.strong, { flex: 1, fontSize: 19, lineHeight: 28 }]}>#{o.number} {o.name}</Text><Text style={s.muted}>{when(o.createdAt, locale)}</Text></View>
          <Text style={[s.strong, { color: ring ? C.goldInk : ended ? C.bad : C.brand }]}>{t(`order_${o.status}`)}</Text>
          {o.scheduledFor && !isFinished(o.status) && <Text style={[s.strong, { color: C.goldInk }]}>{t("wantedFor")} {when(o.scheduledFor, locale)}</Text>}
          <Text style={s.text}>{o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</Text>
          <Text style={[s.muted, o.refund === "failed" && { color: C.bad }]}>{formatPaise(o.totalPaise)}{money && `, ${t(money)}`}. {t(o.fulfilment)}.{many && ` ${o.outletName}.`}{o.etaAt && !isFinished(o.status) && ` ${t("expectedBy")} ${when(o.etaAt, locale)}.`}</Text>
        </Pressable>
        {step && <Button quiet={!ring && step !== "DISPATCHED"} busy={busy === o.id} label={t(`do_${step}` as MessageKey)} onPress={() => (step === "DISPATCHED" ? view() : void act(o.id, () => api.moveOrder(tenantId, o.id, { to: step, version: o.version })))} />}
      </View>);
  };
  return (
    <Screen state={state}>{d && <>
      <View style={[s.panel, { paddingVertical: 4 }]}>{d.outlets.map((o) => (
        <View key={o.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 }}><View style={{ flex: 1 }}>{many && <Text style={s.strong}>{o.name}</Text>}<Text style={o.accepting ? s.text : s.bad}>{t("takingOrders")}</Text></View>
          <Switch accessibilityLabel={`${o.name}: ${t("takingOrders")}`} value={o.accepting} disabled={busy === o.id} onValueChange={(v) => accept(o, v)} trackColor={{ true: C.brand, false: C.control }} thumbColor="#fff" /></View>))}</View>
      <Button quiet label={t("riders")} onPress={() => router.push("/riders")} />
      {open.length ? open.map(card) : <Text style={s.muted}>{t("noOrders")}</Text>}
      {done.length > 0 && <Text style={[s.strong, { color: C.muted, marginTop: 8 }]}>{t("finishedToday")}</Text>}{done.map(card)}</>}</Screen>
  );
}
