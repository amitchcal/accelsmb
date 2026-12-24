import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Text, View } from "react-native";
import { SessionProvider, useSession } from "@/session";
import { OrderAlarm } from "@/alarm";
import { Button, C, s } from "@/ui";

const header = { headerShown: true, headerStyle: { backgroundColor: C.brand }, headerTintColor: "#fff", headerBackButtonDisplayMode: "minimal" } as const;
function Gate() {
  const { status, t, retry } = useSession();
  if (status === "loading") return <View style={[s.screen, { justifyContent: "center" }]}><ActivityIndicator color={C.brand} size="large" /></View>;
  if (status === "offline") return <View style={[s.screen, { justifyContent: "center", padding: 24, gap: 16 }]}><Text style={s.text}>{t("offline")}</Text><Button label={t("tryAgain")} onPress={retry} /></View>;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === "signed-in"}><Stack.Screen name="(tabs)" />
        <Stack.Screen name="chat/[id]" options={{ ...header, title: t("inbox") }} /><Stack.Screen name="customer/[id]" options={{ ...header, title: t("customers") }} /><Stack.Screen name="feedback" options={{ ...header, title: t("feedback") }} />
        <Stack.Screen name="order/[id]" options={{ ...header, title: t("orders") }} /><Stack.Screen name="tool/[id]" options={{ ...header, title: "" }} /><Stack.Screen name="riders" options={{ ...header, title: t("riders") }} /></Stack.Protected>
      <Stack.Protected guard={status === "signed-out"}><Stack.Screen name="login" /></Stack.Protected>
    </Stack>
  );
}
export default function Root() { return <SessionProvider><StatusBar style="auto" /><OrderAlarm><Gate /></OrderAlarm></SessionProvider>; }
