import { useCallback, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorKey, messageStatusKey, when, type Chat } from "@accelsmb/core";
import { useSession } from "@/session";
import { WaitingOrders } from "@/alarm";
import { Button, C, Dial, s, useLoad } from "@/ui";

export default function ChatScreen() {
  const { api, me, t, locale } = useSession(), router = useRouter(), { id } = useLocalSearchParams<{ id: string }>(), tenantId = me?.tenantId ?? "";
  const state = useLoad(useCallback(() => api.chat(tenantId, id), [api, tenantId, id]), 4), c = state.data;
  const [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const list = useRef<ComponentRef<typeof ScrollView>>(null), { bottom } = useSafeAreaInsets(), headerHeight = useHeaderHeight();
  const act = async (work: () => Promise<Chat>) => { setBusy(true); state.setError(null); try { state.setData(await work()); return true; } catch (e) { state.setError(errorKey(e)); return false; } finally { setBusy(false); } };
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={headerHeight}>
      <WaitingOrders />
      <ScrollView ref={list} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}>
        {!c && !state.error && <ActivityIndicator color={C.brand} accessibilityLabel={t("loading")} />}
        {c && <>
          <View><Text style={s.strong}>{c.name || c.phone || t("unknownCustomer")}</Text>{c.phone && <Dial phone={c.phone} />}{c.leadId && <Button quiet label={t("customers")} onPress={() => router.push({ pathname: "/customer/[id]", params: { id: c.leadId! } })} />}</View>
          <View style={[s.panel, { gap: 8 }, c.needsHuman && { backgroundColor: C.goldTint, borderColor: C.gold }]}><Text style={s.strong}>{t(c.needsHuman ? "needsYou" : c.mode === "ai" ? "aiReplying" : "youReplying")}</Text>{!!c.summary && <Text style={s.text}>{c.summary}</Text>}
            <Button quiet={c.mode === "human"} busy={busy} label={t(c.mode === "ai" ? "takeOver" : "giveBack")} onPress={() => void act(() => api.setChatMode(tenantId, c.id, c.mode === "ai" ? "human" : "ai"))} /></View>
          {c.messages.map((m) => { const mine = m.author !== "customer", staff = m.author === "staff", status = messageStatusKey(m.status); return (
            <View key={m.id} style={{ maxWidth: "85%", alignSelf: mine ? "flex-end" : "flex-start" }}>
              <View style={{ borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: staff ? C.brand : mine ? C.tint : C.panel, borderWidth: 1, borderColor: staff ? C.brand : mine ? C.tint : C.line }}>{m.kind === "audio" && <Text style={s.muted}>{t("voiceNote")}</Text>}<Text style={[s.text, staff && { color: "#fff" }]}>{m.body || "…"}</Text></View>
              <Text style={[s.muted, { fontSize: 14, textAlign: mine ? "right" : "left" }, m.status === "failed" && { color: C.bad, fontWeight: "600" }]}>{[staff ? t("team") : m.author === "ai" ? "AI" : null, when(m.createdAt, locale), status && t(status)].filter(Boolean).join(", ")}</Text>
            </View>); })}
        </>}
      </ScrollView>
      <View style={{ borderTopWidth: 1, borderColor: C.line, backgroundColor: C.panel, padding: 12, paddingBottom: 12 + bottom, gap: 8 }}>
        {state.error && <Text accessibilityRole="alert" style={s.bad}>{t(state.error)}</Text>}
        {c && (c.canReply ? <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <TextInput accessibilityLabel={t("writeReply")} placeholder={t("writeReply")} placeholderTextColor={C.muted} multiline maxLength={4000} style={[s.input, { flex: 1, maxHeight: 120, paddingVertical: 11 }]} value={text} onChangeText={setText} />
          <Button label={t("send")} busy={busy} onPress={() => { const v = text.trim(); if (v) void act(() => api.reply(tenantId, c.id, v)).then((sent) => { if (sent) setText(""); }); }} /></View> : <Text style={s.muted}>{t("windowClosed")}</Text>)}
      </View>
    </KeyboardAvoidingView>
  );
}
