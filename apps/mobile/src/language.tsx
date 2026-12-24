import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { LOCALES, LOCALE_NAMES, errorKey, type MessageKey } from "@accelsmb/core";
import { useSession } from "./session";
import { C, s } from "./ui";
export function LanguagePicker() {
  const { t, locale, setLocale } = useSession();
  const [error, setError] = useState<MessageKey | null>(null);
  return (
    <View style={{ gap: 8 }}><Text style={s.strong}>{t("language")}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{LOCALES.map((l) => (
        <Pressable key={l} accessibilityRole="radio" accessibilityState={{ checked: l === locale }} aria-checked={l === locale} onPress={() => { setError(null); setLocale(l).catch((e) => setError(errorKey(e))); }}
          style={[s.button, { borderWidth: 1, borderColor: l === locale ? C.brand : C.line, backgroundColor: l === locale ? C.tint : C.panel }]}><Text style={[s.text, l === locale && { color: C.brand, fontWeight: "700" }]}>{LOCALE_NAMES[l]}</Text></Pressable>))}</View>
      {error && <Text accessibilityRole="alert" style={s.bad}>{t(error)}</Text>}</View>
  );
}
