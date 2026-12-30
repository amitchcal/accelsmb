import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { toolsFor } from "@accelsmb/core";
import { LanguagePicker } from "@/language";
import { useSession } from "@/session";
import { canOrder } from "@/alarm";
import { Button, s } from "@/ui";
export default function Settings() {
  const { me, t, signOut } = useSession();
  const router = useRouter();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.panel}><Text style={s.strong}>{me?.name}</Text><Text style={s.muted}>{me?.phone}</Text></View>
      <View style={s.panel}><LanguagePicker /></View>
      {canOrder(me) && me?.modules?.crm && <Button quiet label={t("customers")} onPress={() => router.navigate("/customers")} />}
      {me?.tenantId && me.modules?.reviews && <Button quiet label={t("feedback")} onPress={() => router.push("/feedback")} />}
      {me?.tenantId && toolsFor(me).map((x) => <Button key={x.id} quiet label={t(x.label)} onPress={() => router.push({ pathname: "/tool/[id]", params: { id: x.id } })} />)}
      <Button quiet label={t("signOut")} onPress={() => void signOut()} />
    </ScrollView>
  );
}
