"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { translate, when, type ChatSummary, type Locale, type MessageKey } from "@accelsmb/core";
import { api } from "@/components/client";

/** Fetches again every few seconds while the page is in front, so a waiting customer is not missed. */
export function usePolled<T>(initial: T, load: () => Promise<T>, seconds = 5): [T, (v: T) => void] {
  const [data, setData] = useState(initial);
  useEffect(() => {
    let live = true;
    const timer = setInterval(() => { if (!document.hidden) void load().then((v) => { if (live) setData(v); }).catch(() => {}); }, seconds * 1000);
    return () => { live = false; clearInterval(timer); };
  }, [load, seconds]);
  return [data, setData];
}
export function ChatRows({ chats, locale }: { chats: ChatSummary[]; locale: Locale }) {
  const t = (k: MessageKey) => translate(locale, k);
  return (
    <ul className="panel divide-y divide-line overflow-hidden">{chats.map((c) => (
      <li key={c.id}><Link href={`/app/inbox/${c.id}`} className={`block px-4 py-3 hover:bg-tint ${c.needsHuman ? "bg-gold-tint" : ""}`}>
        <span className="flex items-baseline justify-between gap-3"><span className="truncate font-bold">{c.name || c.phone || t("unknownCustomer")}</span><span className="shrink-0 text-sm text-muted">{when(c.lastMessageAt, locale)}</span></span>
        <span className="flex items-center justify-between gap-3"><span className="truncate text-muted">{c.preview || t("voiceNote")}</span>{c.unread > 0 && <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-sm font-bold text-white">{c.unread}</span>}</span>
        <span className="text-sm">{c.channel === "web" ? t("unknownCustomer") : "WhatsApp"}{c.needsHuman && <strong className="ml-3 text-gold-ink">{t("needsYou")}</strong>}</span>
      </Link></li>))}</ul>
  );
}
export function InboxList({ tenantId, initial, locale }: { tenantId: string; initial: ChatSummary[]; locale: Locale }) {
  const [load] = useState(() => () => api.chats(tenantId));
  const [chats] = usePolled(initial, load);
  return <div className="grid gap-4"><h1 className="text-2xl font-bold">{translate(locale, "inbox")}</h1>{chats.length ? <ChatRows chats={chats} locale={locale} /> : <p className="panel p-5 text-muted">{translate(locale, "noChats")}</p>}</div>;
}
