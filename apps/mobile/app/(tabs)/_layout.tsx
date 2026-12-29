import { Tabs } from "expo-router";
import { View, type ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/session";
import { canOrder, useWaiting } from "@/alarm";
import { C } from "@/ui";

/** Simple drawn icons: a house, a speech bubble, a person, a stack of items, and sliders. */
const line = (color: ColorValue, width: number, extra = {}) => <View style={{ height: 3, width, borderRadius: 2, backgroundColor: color, ...extra }} />;
const box = { width: 24, height: 24, alignItems: "center", justifyContent: "center" } as const;
const HomeIcon = ({ color }: { color: ColorValue }) => (
  <View style={box}>
    <View style={{ width: 0, height: 0, borderLeftWidth: 12, borderRightWidth: 12, borderBottomWidth: 10, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: color }} />
    <View style={{ width: 16, height: 10, backgroundColor: color, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 }} />
  </View>
);
const InboxIcon = ({ color }: { color: ColorValue }) => (
  <View style={box}><View style={{ width: 22, height: 15, borderRadius: 5, backgroundColor: color }} /><View style={{ width: 0, height: 0, marginRight: 8, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 6, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: color }} /></View>
);
const OrdersIcon = ({ color }: { color: ColorValue }) => (
  <View style={box}><View style={{ width: 10, height: 6, borderWidth: 2, borderBottomWidth: 0, borderColor: color, borderTopLeftRadius: 5, borderTopRightRadius: 5 }} /><View style={{ width: 20, height: 15, borderRadius: 3, backgroundColor: color }} /></View>
);
const PersonIcon = ({ color }: { color: ColorValue }) => (
  <View style={[box, { gap: 2 }]}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} /><View style={{ width: 20, height: 10, borderTopLeftRadius: 10, borderTopRightRadius: 10, backgroundColor: color }} /></View>
);
const StockIcon = ({ color }: { color: ColorValue }) => <View style={[box, { gap: 4 }]}>{line(color, 20)}{line(color, 20)}{line(color, 20)}</View>;
const SettingsIcon = ({ color }: { color: ColorValue }) => (
  <View style={[box, { gap: 5 }]}>{(["flex-start", "flex-end"] as const).map((at) => (
    <View key={at} style={{ width: 22, height: 8, justifyContent: "center" }}>{line(color, 22)}<View style={{ position: "absolute", alignSelf: at, width: 8, height: 8, borderRadius: 4, backgroundColor: color }} /></View>))}</View>
);

export default function TabLayout() {
  const { t, me } = useSession();
  const { bottom } = useSafeAreaInsets();
  const agency = me?.role === "agency_admin", ordering = canOrder(me), waiting = useWaiting();
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: C.brand }, headerTintColor: "#fff", headerTitle: me?.tenantName ?? "AccelSMB",
      tabBarActiveTintColor: C.brand, tabBarInactiveTintColor: C.muted,
      // Tall enough for Hindi and Bengali letters, which reach above and below the line.
      tabBarStyle: { height: 68 + bottom, paddingTop: 6, paddingBottom: 6 + bottom }, tabBarLabelStyle: { fontSize: 12, lineHeight: 20 },
    }}>
      <Tabs.Screen name="index" options={{ title: t(agency ? "clients" : "home"), tabBarIcon: HomeIcon }} />
      <Tabs.Screen name="orders" options={{ title: t("orders"), tabBarIcon: OrdersIcon, href: ordering ? "/orders" : null, tabBarBadge: waiting || undefined, tabBarBadgeStyle: { backgroundColor: C.gold, color: C.ink } }} />
      <Tabs.Screen name="inbox" options={{ title: t("inbox"), tabBarIcon: InboxIcon, href: agency || !(me?.modules?.chatbot || me?.modules?.crm || me?.modules?.voice) ? null : "/inbox" }} />
      <Tabs.Screen name="customers" options={{ title: t("customers"), tabBarIcon: PersonIcon, href: agency || ordering || !me?.modules?.crm ? null : "/customers" }} />
      <Tabs.Screen name="stock" options={{ title: t("stock"), tabBarIcon: StockIcon, href: agency || me?.features.includes("products") ? null : "/stock" }} />
      <Tabs.Screen name="settings" options={{ title: t("settings"), tabBarIcon: SettingsIcon }} />
    </Tabs>
  );
}
