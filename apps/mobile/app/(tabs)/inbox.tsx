import { useCallback } from "react";
import { Text } from "react-native";
import { ChatRows } from "@/chat-rows";
import { useSession } from "@/session";
import { Screen, s, useLoad } from "@/ui";
export default function Inbox() {
  const { api, me, t } = useSession(), tenantId = me?.tenantId ?? "";
  const state = useLoad(useCallback(() => api.chats(tenantId), [api, tenantId]), 5);
  return <Screen state={state}>{state.data?.length ? <ChatRows chats={state.data} /> : <Text style={s.muted}>{t("noChats")}</Text>}</Screen>;
}
