import { useCallback } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { figuresShown, formatPaise, type Feature } from "@accelsmb/core";
import { useSession } from "@/session";
import { canOrder } from "@/alarm";
import { figureText } from "@/tools/growth";
import { Button, C, Screen, s, useLoad } from "@/ui";

export default function Index() { const { me } = useSession(); return me?.role === "agency_admin" ? <Clients /> : <Home />; }

const big = { fontSize: 28, lineHeight: 38, fontWeight: "700", color: C.ink } as const;
/** One sign-in, two homes: the owner sees the business, the person in the shop sees the work. */
function Home() {
  const { api, me, t } = useSession(), router = useRouter(), state = useLoad(useCallback(() => api.home(), [api])), h = state.data, b = h?.business, m = me?.modules, tool = (id: string) => router.push({ pathname: "/tool/[id]", params: { id } });
  const books = !!me?.features.some((f) => ["bookings", "queue", "tables", "home_visits", "trials"].includes(f)), has = (f: Feature) => !!me?.features.includes(f), can = (c: NonNullable<typeof me>["capabilities"][number]) => !!me?.capabilities.includes(c);
  const due = h ? [
    { on: true, n: h.waiting, label: t("waitingChats"), go: () => router.navigate("/inbox") }, { on: !!m?.reviews, n: h.tickets, label: t("openTickets"), bad: true, go: () => router.push("/feedback") },
    { on: !!b && !!m?.campaigns && can("campaigns.approve"), n: b?.offersToApprove ?? 0, label: t("offersWaiting"), go: () => tool("campaigns") }, { on: !!b && !!m?.corporate && can("corporate.use"), n: b?.followUpsDue ?? 0, label: t("followDue"), go: () => tool("corporate") }, { on: !!b && has("dues"), n: b?.duesSoon ?? 0, label: t("duesSoon"), go: () => tool("dues") },
    { on: !!b && !!m?.bills && can("bills.manage"), n: b?.unpaidBills ?? 0, label: `${t("unpaidBills")}: ${formatPaise(b?.unpaidPaise ?? 0)}`, go: () => tool("bills") }].filter((x) => x.on && x.n > 0) : [];
  const Box = ({ label, n, go }: { label: string; n: string | number; go?: () => void }) => <Pressable accessibilityRole={go ? "link" : "text"} disabled={!go} onPress={go} style={[s.panel, { flexGrow: 1, flexBasis: "45%" }]}><Text style={s.muted}>{label}</Text><Text style={big}>{n}</Text></Pressable>;
  return (
    <Screen state={state}>{h && <>
      <Text accessibilityRole="header" style={big}>{t(b ? "today" : "myWork")}</Text>
      {!b && m?.staffday && !h.onDuty && <Notice label={t("notOnDuty")} count={0} onPress={() => tool("day")} />}
      {b && (m?.ordering || m?.bills) && <View style={s.panel}><Text style={s.muted}>{t("sales")}</Text><Text style={{ fontSize: 44, lineHeight: 58, fontWeight: "700", color: C.brand }}>{formatPaise(b.today.salesPaise)}</Text></View>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>{canOrder(me) && <Box label={t("openOrders")} n={h.openOrders} go={() => router.navigate("/orders")} />}{books && <Box label={t("bookingsToday")} n={h.bookingsToday} go={() => tool("bookings")} />}{b && m?.crm && <Box label={t("newLeads")} n={h.leadsToday} go={() => router.navigate("/customers")} />}{b && m?.voice && <Box label={t("missedCalls")} n={b.today.missedCalls} />}{b && m?.staffday && <Box label={t("atWork")} n={b.atWork} go={() => tool("day")} />}{has("applications") && <Box label={t("openApplications")} n={h.openApplications} go={() => tool("applications")} />}{!has("products") && <Box label={t("outOfStock")} n={`${h.outOfStock} / ${h.itemCount}`} go={() => router.navigate("/stock")} />}</View>
      {b && <Text style={s.strong}>{t("toDecide")}</Text>}{due.length ? due.map((x) => <Notice key={x.label} label={x.label} count={x.n} bad={x.bad} onPress={x.go} />) : <Text style={[s.panel, s.muted]}>{t("nothingWaits")}</Text>}
      {b && <View style={[s.panel, { gap: 10 }]}><Text style={s.strong}>{t("growthTitle")}</Text>{figuresShown(m ?? null).map((f) => <View key={f}><Text style={s.text}>{t(`fig_${f}`)}</Text><Text style={s.muted}>{t("beforeStart")}: {figureText(f, b.before[f])}</Text><Text style={s.muted}>{t("lastMonth")}: {figureText(f, b.lastMonth[f])}</Text><Text style={s.strong}>{t("thisMonth")}: {figureText(f, b.month[f])}</Text></View>)}{m?.insights && <Button quiet label={t("openIt")} onPress={() => tool("growth")} />}</View>}
      {b && <View style={[s.panel, { gap: 6 }]}><Text style={s.strong}>{t("dailyBrief")}</Text>
        {!b.brief ? <Text style={s.muted}>{t("briefAt9")}</Text> : ([["newLeads", b.brief.data.leads], ["chats", b.brief.data.chats], ["calls", b.brief.data.calls], ["missedCalls", b.brief.data.missedCalls], ["orders", b.brief.data.orders], ["sales", formatPaise(b.brief.data.salesPaise)], ["reviews", b.brief.data.reviews]] as const).filter(([k]) => (k !== "orders" || m?.ordering) && (k !== "sales" || m?.ordering || m?.bills)).map(([k, v]) => (
          <View key={k} style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={s.muted}>{t(k)}</Text><Text style={s.strong}>{v}</Text></View>))}</View>}</>}</Screen>
  );
}
const Notice = ({ label, count, bad, onPress }: { label: string; count: number; bad?: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="link" onPress={onPress} style={[s.panel, { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: bad ? C.badTint : C.goldTint, borderColor: bad ? C.bad : C.gold }]}>
    <Text style={[s.strong, { flex: 1, color: bad ? C.bad : C.goldInk }]}>{label}</Text>{count > 0 && <Text style={[big, { color: bad ? C.bad : C.goldInk }]}>{count}</Text>}</Pressable>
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
