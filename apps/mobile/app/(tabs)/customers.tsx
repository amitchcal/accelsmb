import { useCallback, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { errorKey, when, type MessageKey } from "@accelsmb/core";
import { useSession } from "@/session";
import { Button, C, Input, Screen, s, useLoad } from "@/ui";
export default function Customers() {
  const { api, me, t, locale } = useSession(), router = useRouter(), tenantId = me?.tenantId ?? "";
  const state = useLoad(useCallback(() => api.leads(tenantId), [api, tenantId]));
  const [q, setQ] = useState(""), [adding, setAdding] = useState(false), [name, setName] = useState(""), [phone, setPhone] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState<MessageKey | null>(null);
  const all = state.data ?? [], digits = q.replace(/\D/g, ""), shown = all.filter((l) => l.name.toLowerCase().includes(q.trim().toLowerCase()) || (digits.length > 2 && !!l.phone?.includes(digits)));
  async function add() {
    setBusy(true); setError(null);
    try { const { id } = await api.createLead(tenantId, { name, phone }); setAdding(false); setName(""); setPhone(""); router.push({ pathname: "/customer/[id]", params: { id } }); }
    catch (e) { setError(errorKey(e)); } finally { setBusy(false); }
  }
  return (
    <Screen state={state}>
      {adding ? <View style={[s.panel, { gap: 12, borderColor: C.brand }]}><Input label={t("name")} value={name} onChangeText={setName} autoFocus maxLength={120} /><Input label={t("phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        {error && <Text accessibilityRole="alert" style={s.bad}>{t(error)}</Text>}<Button label={t("save")} busy={busy} onPress={() => void add()} /><Button quiet label={t("cancel")} onPress={() => setAdding(false)} /></View>
        : <Button label={t("addCustomer")} onPress={() => setAdding(true)} />}
      {all.length > 0 && <TextInput accessibilityLabel={t("searchCustomers")} placeholder={t("searchCustomers")} placeholderTextColor={C.muted} style={s.input} value={q} onChangeText={setQ} />}
      {shown.length === 0 && <Text style={s.muted}>{t(all.length ? "noCustomerMatch" : "noCustomers")}</Text>}
      {shown.map((l) => (
        <Pressable key={l.id} accessibilityRole="link" onPress={() => router.push({ pathname: "/customer/[id]", params: { id: l.id } })} style={({ pressed }) => [s.panel, { flexDirection: "row", gap: 12, paddingVertical: 12 }, pressed && { opacity: 0.7 }]}>
          <View style={{ flex: 1 }}><Text numberOfLines={1} style={s.strong}>{l.name || l.phone}</Text><Text style={s.muted}>{l.phone}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={s.strong}>{t(`stage_${l.stage}`)}</Text><Text style={s.muted}>{when(l.lastInteractionAt, locale)}</Text></View></Pressable>))}
    </Screen>
  );
}
