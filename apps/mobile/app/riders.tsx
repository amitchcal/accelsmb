import { useCallback, useState } from "react";
import { Switch, Text, View } from "react-native";
import { errorKey, type Rider } from "@accelsmb/core";
import { useSession } from "@/session";
import { Button, C, Choices, Input, Screen, s, useLoad } from "@/ui";

export default function Riders() {
  const { api, me, t } = useSession(), tenantId = me?.tenantId ?? "", fixed = me?.outletId ?? null;
  const state = useLoad(useCallback(async () => { const [riders, outlets] = await Promise.all([api.riders(tenantId), api.outlets(tenantId)]); return { riders, outlets: outlets.filter((o) => o.isActive) }; }, [api, tenantId])), d = state.data;
  const [adding, setAdding] = useState(false), [busy, setBusy] = useState(false), [name, setName] = useState(""), [phone, setPhone] = useState(""), [outlet, setOutlet] = useState("");
  const act = async (work: () => Promise<unknown>) => { setBusy(true); try { await work(); await state.refresh(); return true; } catch (e) { state.setError(errorKey(e)); return false; } finally { setBusy(false); } };
  const many = (d?.outlets.length ?? 0) > 1;
  const flip = (r: Rider, isActive: boolean) => void act(() => api.updateRider(tenantId, r.id, { name: r.name, phone: r.phone, outletId: r.outletId, isActive }));
  return (
    <Screen state={state}>{d && <>
      {!adding ? <Button label={t("addRider")} onPress={() => setAdding(true)} /> : <View style={[s.panel, { gap: 12, borderColor: C.brand }]}><Input label={t("name")} value={name} onChangeText={setName} /><Input label={t("phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        {many && !fixed && <Choices label={t("outlet")} value={outlet} onChange={setOutlet} options={[{ value: "", label: t("allOutlets") }, ...d.outlets.map((o) => ({ value: o.id, label: o.name }))]} />}
        <Button busy={busy} label={t("addRider")} onPress={() => void act(() => api.createRider(tenantId, { name, phone, outletId: outlet || null })).then((ok) => { if (ok) { setAdding(false); setName(""); setPhone(""); } })} /><Button quiet label={t("cancel")} onPress={() => setAdding(false)} /></View>}
      {!d.riders.length && <Text style={s.muted}>{t("noRiders")}</Text>}
      {d.riders.map((r) => <View key={r.id} style={[s.panel, { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }]}><View style={{ flex: 1 }}><Text style={s.strong}>{r.name}</Text><Text style={s.muted}>{r.phone}{many && `, ${d.outlets.find((o) => o.id === r.outletId)?.name ?? t("allOutlets")}`}</Text></View>
        <Switch accessibilityLabel={r.name} value={r.isActive} disabled={busy || (!!fixed && r.outletId !== fixed)} onValueChange={(v) => flip(r, v)} trackColor={{ true: C.brand, false: C.control }} thumbColor="#fff" /></View>)}</>}</Screen>
  );
}
