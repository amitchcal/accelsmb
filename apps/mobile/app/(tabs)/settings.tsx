import { ScrollView, Text, View } from "react-native";
import { LanguagePicker } from "@/language";
import { useSession } from "@/session";
import { Button, s } from "@/ui";
export default function Settings() {
  const { me, t, signOut } = useSession();
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.panel}><Text style={s.strong}>{me?.name}</Text><Text style={s.muted}>{me?.phone}</Text></View>
      <View style={s.panel}><LanguagePicker /></View>
      <Button quiet label={t("signOut")} onPress={() => void signOut()} />
    </ScrollView>
  );
}
