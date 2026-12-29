import type { ReactNode } from "react";
import { Text } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { toolsFor, type ToolId } from "@accelsmb/core";
import { useSession } from "@/session";
import { Applications, Dues, Families, Products } from "@/tools/advisor";
import { Bookings } from "@/tools/bookings";
import { Batches, Files, Google, Reports, Support } from "@/tools/care";
import { Corporate } from "@/tools/corporate";
import { Discovery, Features, Growth } from "@/tools/growth";
import { Content } from "@/tools/content";
import { Bills, Day, Members } from "@/tools/money";
import { Campaigns, Coupons, Links, Sequences } from "@/tools/reach";
import { s } from "@/ui";

const SCREENS: Record<ToolId, () => ReactNode> = { bookings: Bookings, members: Members, dues: Dues, families: Families, applications: Applications, products: Products, bills: Bills, files: Files, batches: Batches, campaigns: Campaigns, content: Content, coupons: Coupons, sequences: Sequences, links: Links, google: Google, reports: Reports, day: Day, support: Support, growth: Growth, discovery: Discovery, corporate: Corporate, features: Features };
export default function ToolScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), { me, t } = useSession(), tool = me && toolsFor(me).find((x) => x.id === id);
  if (!tool) return <Text style={[s.bad, { padding: 16 }]}>{t("failed")}</Text>;
  const Show = SCREENS[tool.id];
  return <><Stack.Screen options={{ title: t(tool.label) }} /><Show /></>;
}
