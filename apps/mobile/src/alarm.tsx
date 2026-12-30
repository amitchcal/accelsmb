import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState, Pressable, Text } from "react-native";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { usePathname, useRouter } from "expo-router";
import type { Me } from "@accelsmb/core";
import { useSession } from "./session";

const Waiting = createContext({ count: 0, look: () => {} });
export const useWaiting = () => useContext(Waiting).count;
/** Call after changing an order, so the bell stops the moment it is accepted. */
export const useOrdersChanged = () => useContext(Waiting).look;
export const canOrder = (me: Me | null) => !!me?.modules?.ordering && me.capabilities.includes("orders.manage");

/** Rings on every screen until each new order is accepted, also when the phone is on silent (FC-06). Works while the app is open. */
export function OrderAlarm({ children }: { children: ReactNode }) {
  const { api, me, status } = useSession(), [waiting, setWaiting] = useState(0);
  const player = useAudioPlayer(require("../assets/bell.wav")), on = status === "signed-in" && canOrder(me), tenantId = me?.tenantId ?? "";
  const look = useCallback(() => { if (on && AppState.currentState !== "background") void api.orders(tenantId).then((all) => setWaiting(all.filter((o) => o.status === "ACKNOWLEDGED").length)).catch(() => {}); }, [on, api, tenantId]);
  useEffect(() => {
    if (!on) { setWaiting(0); return; }
    look();
    const timer = setInterval(look, 5000), back = AppState.addEventListener("change", (s) => { if (s === "active") look(); });
    return () => { clearInterval(timer); back.remove(); };
  }, [on, look]);
  const ring = on && waiting > 0, value = useMemo(() => ({ count: on ? waiting : 0, look }), [on, waiting, look]);
  useEffect(() => {
    if (!ring) return;
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    player.loop = true; player.volume = 1; player.play();
    return () => { try { player.pause(); void player.seekTo(0); } catch { /* the app is closing */ } };
  }, [ring, player]);
  return <Waiting.Provider value={value}>{children}</Waiting.Provider>;
}
export function WaitingOrders() {
  const n = useWaiting(), { t } = useSession(), router = useRouter(), path = usePathname();
  if (!n || path === "/orders") return null;
  return <Pressable accessibilityRole="link" onPress={() => router.navigate("/orders")} style={{ minHeight: 56, borderRadius: 12, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, backgroundColor: "#f2a516" }}>
    <Text style={{ flex: 1, fontSize: 18, lineHeight: 26, fontWeight: "700", color: "#10231f" }}>{t("ordersWaiting")}</Text><Text style={{ fontSize: 24, lineHeight: 32, fontWeight: "700", color: "#10231f" }}>{n}</Text></Pressable>;
}
