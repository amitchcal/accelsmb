import { useCallback, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { useFocusEffect } from "expo-router";
import { errorKey, type MessageKey } from "@accelsmb/core";
import { WaitingOrders } from "./alarm";
import { useSession } from "./session";

export const C = { bg: "#f1f5f3", panel: "#ffffff", ink: "#10231f", muted: "#52655f", line: "#d5dfdb", brand: "#0a5c50", tint: "#e0efeb", gold: "#f2a516", goldTint: "#fdf0d3", goldInk: "#7a4d00", bad: "#b3261e", badTint: "#fbe5e3", control: "#8fa19b" };
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg }, content: { padding: 16, gap: 12, paddingBottom: 32, width: "100%", maxWidth: 720, alignSelf: "center" },
  panel: { backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 12, padding: 16 },
  text: { color: C.ink, fontSize: 16, lineHeight: 24 }, muted: { color: C.muted, fontSize: 15, lineHeight: 22 }, strong: { color: C.ink, fontSize: 17, lineHeight: 25, fontWeight: "600" }, bad: { color: C.bad, fontSize: 16, lineHeight: 24, fontWeight: "600" },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.control, borderRadius: 8, paddingHorizontal: 12, fontSize: 17, color: C.ink, backgroundColor: C.panel },
  button: { minHeight: 48, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
});

export function Button({ label, onPress, busy, quiet }: { label: string; onPress: () => void; busy?: boolean; quiet?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy, busy: !!busy }} disabled={busy} onPress={onPress}
      style={({ pressed }) => [s.button, quiet ? { borderWidth: 1, borderColor: C.line, backgroundColor: C.panel } : { backgroundColor: C.brand }, (pressed || busy) && { opacity: 0.7 }]}>
      {busy ? <ActivityIndicator color={quiet ? C.brand : "#fff"} /> : <Text style={{ color: quiet ? C.ink : "#fff", fontSize: 17, lineHeight: 25, fontWeight: "600" }}>{label}</Text>}
    </Pressable>
  );
}
export const Input = ({ label, ...p }: TextInputProps & { label: string }) => <View style={{ gap: 6 }}><Text style={s.strong}>{label}</Text><TextInput accessibilityLabel={label} style={s.input} placeholderTextColor={C.muted} {...p} /></View>;

/** One choice out of a few, such as an outlet. */
export const Choices = ({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) => (
  <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{options.map((o) => { const on = o.value === value; return (
    <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)} style={[s.button, { borderWidth: 1, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brand : C.panel }]}><Text style={[s.strong, on && { color: "#fff" }]}>{o.label}</Text></Pressable>); })}</View>
);

/** A phone number that opens the dialler. */
export const Dial = ({ phone }: { phone: string }) => <Text accessibilityRole="link" onPress={() => void Linking.openURL(`tel:${phone}`)} style={[s.strong, { color: C.brand, textDecorationLine: "underline", paddingVertical: 8 }]}>{phone}</Text>;

/** Loads when the screen opens and on pull-to-refresh; keeps showing old data if a refresh fails. */
export function useLoad<T>(fn: () => Promise<T>, everySeconds = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => { try { setData(await fn()); setError(null); } catch (e) { setError(errorKey(e)); } }, [fn]);
  useFocusEffect(useCallback(() => {
    void load();
    if (!everySeconds) return;
    const timer = setInterval(() => void load(), everySeconds * 1000); // only while this screen is in front
    return () => clearInterval(timer);
  }, [load, everySeconds]));
  return { data, setData, error, setError, refreshing, refresh: async () => { setRefreshing(true); await load(); setRefreshing(false); } };
}
export function Screen({ state, children }: { state: { data: unknown; error: MessageKey | null; refreshing: boolean; refresh: () => Promise<void> }; children: ReactNode }) {
  const { t } = useSession();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={state.refreshing} onRefresh={() => void state.refresh()} tintColor={C.brand} />}>
      <WaitingOrders />
      {state.error && <View style={{ gap: 12 }}><Text accessibilityRole="alert" style={s.bad}>{t(state.error)}</Text>{state.data === null && <Button quiet label={t("tryAgain")} onPress={() => void state.refresh()} />}</View>}
      {state.data === null && !state.error && <ActivityIndicator color={C.brand} style={{ marginTop: 48 }} accessibilityLabel={t("loading")} />}
      {state.data !== null && children}
    </ScrollView>
  );
}
