import { useCallback, useState } from "react";
import { Switch, Text, TextInput, View } from "react-native";
import { errorKey, formatPaise, type CatalogItem } from "@accelsmb/core";
import { useSession } from "@/session";
import { C, Screen, s, useLoad } from "@/ui";

export default function Stock() {
  const { api, me, t } = useSession();
  const tenantId = me?.tenantId ?? "";
  const state = useLoad(useCallback(() => api.catalog(tenantId), [api, tenantId]));
  const [q, setQ] = useState("");
  const active = state.data?.filter((i) => i.isActive) ?? [];
  const items = active.filter((i) => `${i.name} ${i.category}`.toLowerCase().includes(q.trim().toLowerCase()));
  const set = (id: string, inStock: boolean) => state.setData((d) => d?.map((i) => (i.id === id ? { ...i, inStock } : i)) ?? d);
  async function flip(i: CatalogItem, inStock: boolean) {
    set(i.id, inStock); state.setError(null);
    try { await api.setStock(tenantId, i.id, inStock); } catch (e) { set(i.id, !inStock); state.setError(errorKey(e)); }
  }
  return (
    <Screen state={state}>
      {active.length > 0 && <TextInput accessibilityLabel={t("searchItems")} placeholder={t("searchItems")} placeholderTextColor={C.muted} style={s.input} value={q} onChangeText={setQ} />}
      {items.length === 0 && <Text style={s.muted}>{t(active.length ? "noMatch" : "noItems")}</Text>}
      {items.map((i) => (
        <View key={i.id} style={[s.panel, { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 }]}>
          <View style={{ flex: 1 }}><Text style={s.strong}>{i.name}</Text><Text style={s.muted}>{formatPaise(i.pricePaise)} · <Text style={{ color: i.inStock ? C.brand : C.bad, fontWeight: "600" }}>{t(i.inStock ? "inStock" : "outOfStock")}</Text></Text></View>
          <Switch accessibilityLabel={`${i.name}: ${t("inStock")}`} value={i.inStock} onValueChange={(v) => void flip(i, v)} trackColor={{ true: C.brand, false: C.control }} thumbColor="#fff" />
        </View>))}
    </Screen>
  );
}
