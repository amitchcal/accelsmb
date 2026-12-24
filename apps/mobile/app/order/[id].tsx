import { useCallback, useState } from "react";
import { Linking, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { errorKey, formatPaise, isFinished, mainStep, moneyKey, nextStatuses, when, type MessageKey, type OrderDetail, type OrderStatus } from "@accelsmb/core";
import { useOrdersChanged } from "@/alarm";
import { useSession } from "@/session";
import { Picture } from "@/tools/kit";
import { Button, C, Dial, Input, Screen, s, useLoad } from "@/ui";

const maps = (p: { lat: number; lng: number }) => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`);
const Row = ({ a, b, strong }: { a: string; b: string; strong?: boolean }) => <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}><Text style={[strong ? s.strong : s.text, { flex: 1 }]}>{a}</Text><Text style={strong ? s.strong : s.text}>{b}</Text></View>;

export default function Order() {
  const { api, me, t, locale } = useSession(), router = useRouter(), ordersChanged = useOrdersChanged(), { id } = useLocalSearchParams<{ id: string }>(), tenantId = me?.tenantId ?? "";
  const state = useLoad(useCallback(() => api.order(tenantId, id), [api, tenantId, id]), 5), riders = useLoad(useCallback(() => api.riders(tenantId), [api, tenantId])), o = state.data;
  const [busy, setBusy] = useState(false), [ending, setEnding] = useState<"REJECTED" | "CANCELLED" | null>(null), [reason, setReason] = useState(""), [swap, setSwap] = useState(false), [other, setOther] = useState(false), [company, setCompany] = useState(""), [url, setUrl] = useState("");
  const act = async (work: () => Promise<OrderDetail>) => { setBusy(true); state.setError(null); try { state.setData(await work()); return true; } catch (e) { await state.refresh(); state.setError(errorKey(e)); return false; } finally { setBusy(false); ordersChanged(); } };
  if (!o) return <Screen state={state}>{null}</Screen>;
  const move = (to: OrderStatus, why = "") => act(() => api.moveOrder(tenantId, o.id, { to, version: o.version, reason: why }));
  const assign = async (to: Parameters<typeof api.assignOrder>[2]) => { if (await act(() => api.assignOrder(tenantId, o.id, to))) { setSwap(false); setOther(false); } };
  const step = mainStep(o), ends = nextStatuses(o.status, "staff", o.fulfilment).filter((x) => x === "REJECTED" || x === "CANCELLED") as ("REJECTED" | "CANCELLED")[], d = o.delivery, money = moneyKey(o);
  const able = riders.data?.filter((r) => r.isActive && (!r.outletId || r.outletId === o.outletId)) ?? [], bad = o.status === "REJECTED" || o.status === "CANCELLED";
  return (
    <Screen state={state}>
      <View><Text style={{ fontSize: 30, lineHeight: 42, fontWeight: "700", color: C.ink }}>#{o.number}</Text><Text style={[s.strong, { fontSize: 20, lineHeight: 30, color: o.status === "ACKNOWLEDGED" ? C.goldInk : bad ? C.bad : C.brand }]}>{t(`order_${o.status}`)}</Text>
        {!!o.reason && <Text style={s.text}>{o.reason}</Text>}{o.etaAt && !isFinished(o.status) && <Text style={s.text}>{t("expectedBy")} {when(o.etaAt, locale)}</Text>}</View>
      {o.scheduledFor && <Text style={[s.panel, s.strong, { backgroundColor: C.goldTint, borderColor: C.gold, color: C.goldInk }]}>{t("wantedFor")} {when(o.scheduledFor, locale)}</Text>}
      {o.status === "RX_VERIFICATION" && <Button label={t("checkPicture")} onPress={() => router.push({ pathname: "/tool/[id]", params: { id: "files" } })} />}
      {o.fileId && <Picture path={`/tenants/${tenantId}/files/${o.fileId}`} label={t("openPicture")} />}
      {step && step !== "DISPATCHED" && <Button busy={busy} quiet={o.status === "OUT_FOR_DELIVERY"} label={t(`do_${step}` as MessageKey)} onPress={() => void move(step)} />}
      {(step === "DISPATCHED" || (o.status === "DISPATCHED" && swap)) && <View style={[s.panel, { gap: 12, borderColor: C.brand }]}><Text style={s.strong}>{t("chooseRider")}</Text>
        {able.map((r) => <Button key={r.id} busy={busy} label={r.name} onPress={() => void assign({ riderId: r.id })} />)}
        {riders.data && !able.length && <><Text style={s.text}>{t("noRiders")}</Text><Button quiet label={t("addRider")} onPress={() => router.push("/riders")} /></>}
        {o.canCourier && <Button quiet busy={busy} label={t("bookCourier")} onPress={() => void act(async () => { await api.courier(tenantId, o.id); return api.order(tenantId, o.id); })} />}
        {!other ? <Button quiet label={t("otherCompany")} onPress={() => setOther(true)} /> : <><Input label={t("companyName")} value={company} onChangeText={setCompany} maxLength={60} /><Input label={t("trackingLink")} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://" /><Button quiet busy={busy} label={t("do_DISPATCHED")} onPress={() => { if (company.trim()) void assign({ company: company.trim(), trackingUrl: url.trim() }); }} /></>}</View>}
      {d && (d.status === "assigned" || d.status === "started") && <View style={[s.panel, { gap: 8 }]}><Text style={s.strong}>{d.rider}</Text>{d.phone && <Dial phone={d.phone} />}
        {d.link && <Button label={t("sendRiderLink")} onPress={() => void Linking.openURL(`https://wa.me/${d.phone!.slice(1)}?text=${encodeURIComponent(`#${o.number}: ${d.link}`)}`)} />}
        {d.trackingUrl && <Button quiet label={t("trackingLink")} onPress={() => void Linking.openURL(d.trackingUrl!)} />}
        {d.place && <><Button quiet label={t("riderMap")} onPress={() => maps(d.place!)} />{d.placeAt && <Text style={s.muted}>{when(d.placeAt, locale)}</Text>}</>}
        {o.status === "DISPATCHED" && !swap && <Button quiet label={t("changeRider")} onPress={() => setSwap(true)} />}</View>}
      <View style={[s.panel, { gap: 6 }]}>{o.items.map((i) => <Row key={i.id} a={`${i.qty} × ${i.name}`} b={formatPaise(i.qty * i.pricePaise)} />)}{o.discountPaise > 0 && <Row a={t("discount")} b={`−${formatPaise(o.discountPaise)}`} />}{o.feePaise > 0 && <Row a={t("deliveryFee")} b={formatPaise(o.feePaise)} />}<Row strong a={t("total")} b={formatPaise(o.totalPaise)} />
        {money && <Text style={o.refund === "failed" ? s.bad : s.strong}>{t(money)}</Text>}{!!o.note && <Text style={[s.strong, { backgroundColor: C.goldTint, color: C.goldInk, padding: 12, borderRadius: 8, overflow: "hidden" }]}>{o.note}</Text>}</View>
      <View style={[s.panel, { gap: 6 }]}><Text style={s.strong}>{o.name}</Text><Text style={s.text}>{t(o.fulfilment)}, {o.outletName}</Text>{!!o.address && <Text style={s.text}>{o.address}</Text>}<Dial phone={o.phone} />{o.place && <Button quiet label={t("openMap")} onPress={() => maps(o.place!)} />}{o.leadId && <Button quiet label={t("customers")} onPress={() => router.push({ pathname: "/customer/[id]", params: { id: o.leadId! } })} />}</View>
      {d?.hasPhoto && <View style={[s.panel, { gap: 8 }]}><Text style={s.strong}>{t("deliveryPhoto")}</Text><Picture path={`/tenants/${tenantId}/orders/${o.id}/photo`} label={t("deliveryPhoto")} /></View>}
      <View style={[s.panel, { gap: 4 }]}><Text style={s.strong}>{t("history")}</Text>{o.events.map((e, i) => <Row key={i} a={t(`order_${e.status}` as MessageKey)} b={when(e.at, locale)} />)}</View>
      {ending ? <View style={[s.panel, { gap: 12, borderColor: C.bad }]}><Input label={t("reasonAsk")} value={reason} onChangeText={setReason} maxLength={300} /><Button busy={busy} label={t(`do_${ending}`)} onPress={() => { if (reason.trim()) void move(ending, reason.trim()).then((ok) => { if (ok) setEnding(null); }); }} /><Button quiet label={t("back")} onPress={() => setEnding(null)} /></View>
        : ends.length > 0 && <Button quiet label={t(ends.includes("REJECTED") ? "do_REJECTED" : "do_CANCELLED")} onPress={() => setEnding(ends.includes("REJECTED") ? "REJECTED" : "CANCELLED")} />}
    </Screen>
  );
}
