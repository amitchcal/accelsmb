import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { errorKey, normalisePhone, type MessageKey } from "@accelsmb/core";
import { LanguagePicker } from "@/language";
import { useSession } from "@/session";
import { Button, C, Input, s } from "@/ui";

export default function Login() {
  const { t, api, signIn } = useSession();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  async function submit() {
    if (!normalisePhone(phone)) return setError("badPhone");
    if (step === "code" && !/^\d{6}$/.test(code)) return setError("wrongCode");
    setBusy(true); setError(null);
    try { if (step === "phone") { await api.requestCode(phone); setStep("code"); } else await signIn(phone, code); }
    catch (e) { setError(errorKey(e)); }
    setBusy(false);
  }
  return (
    <SafeAreaView style={s.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: "center", gap: 24, maxWidth: 460 }]} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 28, lineHeight: 36, fontWeight: "700", color: C.brand }}>AccelSMB</Text>
        <View style={[s.panel, { gap: 16 }]}>
          <Text accessibilityRole="header" style={{ fontSize: 24, lineHeight: 34, fontWeight: "700", color: C.ink }}>{t("signIn")}</Text>
          {step === "phone"
            ? <Input key="phone" label={t("phone")} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="98765 43210" onSubmitEditing={() => void submit()} />
            : <><Text style={s.muted}>{t("codeSent")}</Text><Input key="code" label={t("code")} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ""))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6} autoFocus /></>}
          {error && <Text accessibilityRole="alert" style={s.bad}>{t(error)}</Text>}
          <Button label={t(step === "phone" ? "sendCode" : "verify")} busy={busy} onPress={() => void submit()} />
          {step === "code" && <Pressable accessibilityRole="button" style={s.button} onPress={() => { setStep("phone"); setCode(""); setError(null); }}><Text style={{ color: C.brand, fontSize: 16, lineHeight: 24, fontWeight: "600" }}>{t("changeNumber")}</Text></Pressable>}
        </View>
        <LanguagePicker />
      </ScrollView>
    </KeyboardAvoidingView></SafeAreaView>
  );
}
