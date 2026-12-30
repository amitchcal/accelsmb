import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { errorKey, when } from "@accelsmb/core";
import { useSession } from "@/session";
import { Button, C, Dial, Screen, s, useLoad } from "@/ui";
export default function FeedbackScreen() {
  const { api, me, t, locale } = useSession(), tenantId = me?.tenantId ?? "";
  const state = useLoad(useCallback(() => api.feedback(tenantId), [api, tenantId]));
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (id: string, work: () => Promise<unknown>) => { setBusy(id); try { await work(); state.setData(await api.feedback(tenantId)); state.setError(null); } catch (e) { state.setError(errorKey(e)); } finally { setBusy(null); } };
  return (
    <Screen state={state}>
      {state.data?.length === 0 && <Text style={s.muted}>{t("noFeedback")}</Text>}
      {state.data?.map((f) => (
        <View key={f.id} style={[s.panel, { gap: 6 }, f.ticket === "open" && { backgroundColor: C.badTint, borderColor: C.bad }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Text style={s.strong}>{f.rating} / 5</Text><Text style={s.muted}>{when(f.ratedAt, locale)}</Text></View>
          {!!f.comment && <Text style={s.text}>{f.comment}</Text>}{!!f.name && <Text style={s.muted}>{f.name}</Text>}{f.phone && <Dial phone={f.phone} />}
          {f.escalated && f.ticket === "open" && <Text style={s.bad}>{t("escalated")}</Text>}{!!f.outletName && <Text style={s.muted}>{f.outletName}</Text>}
          {f.apologyCode ? <Text style={s.strong}>{t("apologySent")}: {f.apologyCode}</Text> : f.ticket && f.leadId && <Button quiet label={t("sendApology")} busy={busy === f.id} onPress={() => void act(f.id, () => api.apologise(tenantId, f.id))} />}
          {f.ticket === "open" && <Button label={t("markSettled")} busy={busy === f.id} onPress={() => void act(f.id, () => api.closeTicket(tenantId, f.id))} />}{f.ticket === "closed" && <Text style={[s.strong, { color: C.brand }]}>{t("settled")}</Text>}
        </View>))}
    </Screen>
  );
}
