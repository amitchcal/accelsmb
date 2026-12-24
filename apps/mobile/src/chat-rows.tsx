import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { when, type ChatSummary } from "@accelsmb/core";
import { useSession } from "./session";
import { C, s } from "./ui";
export function ChatRows({ chats }: { chats: ChatSummary[] }) {
  const { t, locale } = useSession(), router = useRouter();
  return chats.map((c) => (
    <Pressable key={c.id} accessibilityRole="link" onPress={() => router.push({ pathname: "/chat/[id]", params: { id: c.id } })} style={({ pressed }) => [s.panel, { gap: 2, paddingVertical: 12 }, c.needsHuman && { backgroundColor: C.goldTint, borderColor: C.gold }, pressed && { opacity: 0.7 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}><Text numberOfLines={1} style={[s.strong, { flex: 1 }]}>{c.name || c.phone || t("unknownCustomer")}</Text><Text style={s.muted}>{when(c.lastMessageAt, locale)}</Text></View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}><Text numberOfLines={1} style={[s.muted, { flex: 1 }]}>{c.preview || t("voiceNote")}</Text>
        {c.unread > 0 && <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: "center", justifyContent: "center", backgroundColor: C.brand }}><Text style={{ color: "#fff", fontWeight: "700", fontSize: 14 }}>{c.unread}</Text></View>}</View>
      {c.needsHuman && <Text style={{ color: C.goldInk, fontWeight: "700", fontSize: 15, lineHeight: 22 }}>{t("needsYou")}</Text>}
    </Pressable>));
}
